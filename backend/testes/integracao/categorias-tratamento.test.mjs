import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { after, before, describe, it } from 'node:test'
import pg from 'pg'
import { hashToken } from '../../src/modulos/auth/sessao.ts'

const url = process.env.TEST_DATABASE_URL

describe('Categorias Testes e Tratamento — migração e catálogo real', { skip: !url && 'Defina TEST_DATABASE_URL para o banco descartável.' }, () => {
  const schema = `categorias_${randomUUID().replaceAll('-', '')}`, token = randomUUID()
  let c, pool, servidor, api, origin, tratamentoId, produtoAntigo, sql
  const testesAntigos = []
  before(async () => {
    c = new pg.Client({ connectionString: url }); await c.connect()
    await c.query(`CREATE SCHEMA ${schema}`); await c.query(`SET search_path TO ${schema}`)
    for (const f of ['01_catalogo.sql', '10_clientes.sql']) await c.query(await readFile(new URL(`../../db/init/${f}`, import.meta.url), 'utf8'))
    tratamentoId = (await c.query("SELECT id FROM categorias WHERE slug='condicionadores'")).rows[0].id
    produtoAntigo = (await c.query("INSERT INTO produtos(categoria_id,nome,preco,estoque) VALUES($1,'Condicionador existente',2990,7) RETURNING id", [tratamentoId])).rows[0].id
    await c.query("INSERT INTO condicionadores(produto_id,tipo,tipo_agua) VALUES($1,'condicionador','ambos')", [produtoAntigo])
    for (const ativo of [true, false]) {
      const p = (await c.query("INSERT INTO produtos(categoria_id,nome,preco,estoque,ativo) VALUES($1,'Teste antigo de pH',2490,7,$2) RETURNING id", [tratamentoId, ativo])).rows[0]
      await c.query("INSERT INTO condicionadores(produto_id,tipo,tipo_agua,volume_ml) VALUES($1,'teste_agua','ambos',20)", [p.id])
      testesAntigos.push({ id: p.id, ativo })
    }
    sql = await readFile(new URL('../../db/init/39_categorias_testes_tratamento.sql', import.meta.url), 'utf8')
    await c.query(sql)
    const id = (await c.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Admin fixture','admin@categorias.example','hash-fixture','admin') RETURNING id")).rows[0].id
    await c.query("INSERT INTO sessoes(token_hash,cliente_id,expira_em) VALUES($1,$2,now()+interval '1 hour')", [hashToken(token), id])
    const u = new URL(url); u.searchParams.set('options', `-c search_path=${schema}`); process.env.DATABASE_URL = u.toString()
    const { app } = await import('../../src/app.ts')
    pool = (await import('../../src/config/db.ts')).db
    origin = (await import('../../src/config/env.ts')).env.corsOrigin
    servidor = app.listen(0, '127.0.0.1'); await once(servidor, 'listening')
    api = `http://127.0.0.1:${servidor.address().port}/api`
  })
  after(async () => {
    try { if (servidor) await new Promise(r => servidor.close(r)); if (pool) await pool.end() }
    finally { if (c) { try { await c.query(`DROP SCHEMA ${schema} CASCADE`) } finally { await c.end() } } }
  })
  function criar(body) {
    return fetch(api + '/produtos', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: `sid=${token}` }, body: JSON.stringify(body) })
  }
  it('expõe as duas categorias e preserva ID, ficha, preço e saldo anteriores ao reaplicar', async () => {
    await c.query(sql)
    const categorias = await (await fetch(api + '/categorias?limite=100')).json()
    assert.equal(categorias.itens.find(c => c.slug === 'condicionadores').nome, 'Tratamento')
    assert.equal(categorias.itens.find(c => c.slug === 'condicionadores').id, tratamentoId)
    assert.equal(categorias.itens.filter(c => c.slug === 'testes').length, 1)
    assert.equal(categorias.itens.find(c => c.slug === 'testes').nome, 'Testes')
    const produto = await (await fetch(api + `/produtos/${produtoAntigo}`)).json()
    assert.equal(produto.preco, 2990); assert.equal(produto.categoriaId, tratamentoId)
    assert.equal(produto.ficha.dados.tipo, 'condicionador')
    assert.equal((await c.query('SELECT estoque FROM produtos WHERE id=$1', [produtoAntigo])).rows[0].estoque, 7)
  })
  for (const tipo of ['acidificante', 'alcalinizante', 'condicionador', 'medicamento']) it(`cadastra e lista ${tipo} com ficha em Tratamento`, async () => {
    const r = await criar({ categoriaId: tratamentoId, nome: `Tratamento ${tipo}`, preco: 1500, ficha: { tipo: 'condicionadores', dados: { tipo, tipoAgua: 'doce' } } })
    assert.equal(r.status, 201)
    const produto = await r.json(); assert.equal(produto.ficha.dados.tipo, tipo)
    const lista = await (await fetch(api + '/produtos?categoria=condicionadores&incluir_ficha=true&limite=100')).json()
    assert.ok(lista.itens.some(p => p.id === produto.id && p.ficha.dados.tipo === tipo))
    assert.equal(lista.itens.every(p => p.categoriaId === tratamentoId), true)
  })
  it('cadastra testes de pH, amônia e nitrito separados de Tratamento', async () => {
    const id = (await c.query("SELECT id FROM categorias WHERE slug='testes'")).rows[0].id
    for (const parametro of ['pH', 'amônia', 'nitrito']) {
      const r = await criar({ categoriaId: id, nome: `Teste de ${parametro}`, descricao: `Medição de ${parametro}`, preco: 3500, ficha: null })
      assert.equal(r.status, 201)
      const p = await r.json(); assert.equal(p.categoria, 'testes'); assert.equal(p.ficha, null)
    }
    const testes = await (await fetch(api + '/produtos?categoria=testes&incluir_ficha=true')).json()
    assert.equal(testes.total, 3); assert.ok(testes.itens.every(p => p.categoriaId === id))
    const tratamentos = await (await fetch(api + '/produtos?categoria=condicionadores')).json()
    assert.equal(tratamentos.itens.some(p => p.categoriaId === id), false)
  })

  it('migração 40 move só testes identificados pela ficha, incluindo inativos, sem perder dados', async () => {
    const sql40 = await readFile(new URL('../../db/init/40_reclassificar_testes_agua.sql', import.meta.url), 'utf8')
    // O nome não pode disparar a migração de um condicionador legítimo.
    await c.query("UPDATE produtos SET nome='Teste de nome de condicionador' WHERE id=$1", [produtoAntigo])
    const antes = (await c.query('SELECT id,nome,preco,estoque,ativo,imagem_url FROM produtos ORDER BY id')).rows
    await c.query(sql40)
    assert.deepEqual((await c.query('SELECT id,nome,preco,estoque,ativo,imagem_url FROM produtos ORDER BY id')).rows, antes)
    const testesId = (await c.query("SELECT id FROM categorias WHERE slug='testes'")).rows[0].id
    for (const p of testesAntigos) {
      const atual = (await c.query('SELECT categoria_id,atualizado_em FROM produtos WHERE id=$1', [p.id])).rows[0]
      assert.equal(atual.categoria_id, testesId)
      assert.equal((await c.query('SELECT volume_ml FROM condicionadores WHERE produto_id=$1', [p.id])).rows[0].volume_ml, 20)
      const r = await fetch(api + `/produtos/${p.id}`)
      assert.equal(r.status, p.ativo ? 200 : 404)
      if (p.ativo) { const dto = await r.json(); assert.equal(dto.categoria, 'testes'); assert.equal(dto.ficha, null) }
      await c.query(sql40)
      assert.equal((await c.query('SELECT atualizado_em FROM produtos WHERE id=$1', [p.id])).rows[0].atualizado_em.getTime(), atual.atualizado_em.getTime())
    }
    assert.equal((await c.query('SELECT categoria_id FROM produtos WHERE id=$1', [produtoAntigo])).rows[0].categoria_id, tratamentoId)
    const tratamento = await (await fetch(api + '/produtos?categoria=condicionadores&limite=100')).json()
    assert.equal(tratamento.itens.some(p => testesAntigos.some(t => t.id === p.id)), false)
  })

  it('recusa novos testes cadastrados como tratamento pela API', async () => {
    const r = await criar({ categoriaId: tratamentoId, nome: 'Teste incorreto', preco: 1000, ficha: { tipo: 'condicionadores', dados: { tipo: 'teste_agua', tipoAgua: 'ambos' } } })
    assert.equal(r.status, 400)
    assert.match((await r.json()).detalhes['ficha.dados.tipo'], /categoria Testes/)
    assert.equal((await c.query("SELECT count(*)::integer AS n FROM produtos WHERE nome='Teste incorreto'")).rows[0].n, 0)
  })

  it('recusa transformar um tratamento em teste na edição e preserva o produto', async () => {
    const antes = await (await fetch(api + `/produtos/${produtoAntigo}`)).json()
    const r = await fetch(api + `/produtos/${produtoAntigo}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: `sid=${token}` }, body: JSON.stringify({ ficha: { dados: { tipo: 'teste_agua' } } }) })
    assert.equal(r.status, 400)
    assert.match((await r.json()).detalhes['ficha.dados.tipo'], /categoria Testes/)
    assert.deepEqual(await (await fetch(api + `/produtos/${produtoAntigo}`)).json(), antes)
  })

  it('aceita tratamento como filtro público e mantém o identificador antigo compatível', async () => {
    const legado = await (await fetch(api + '/produtos?categoria=condicionadores&incluir_ficha=true')).json()
    const novo = await (await fetch(api + '/produtos?categoria=tratamento&incluir_ficha=true')).json()
    assert.deepEqual(novo, legado)
    assert.ok(novo.total > 0)
    const r = await fetch(api + '/categorias', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: `sid=${token}` }, body: JSON.stringify({ nome: 'Outra categoria', slug: 'tratamento' }) })
    assert.equal(r.status, 400)
  })
})
