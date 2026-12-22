import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, afterEach, describe, it, mock } from 'node:test'
import pg from 'pg'
import { hashToken } from '../../src/modulos/auth/sessao.ts'

const url = process.env.TEST_DATABASE_URL

describe('Cadastro com estoque inicial — transação e histórico reais', { skip: !url && 'Defina TEST_DATABASE_URL para o banco descartável.' }, () => {
  const schema = `estoque_inicial_${randomUUID().replaceAll('-', '')}`, token = randomUUID()
  let c, pool, servidor, api, origin, categoriaId, autorId, limite, repository
  before(async () => {
    c = new pg.Client({ connectionString: url }); await c.connect()
    await c.query(`CREATE SCHEMA ${schema}`); await c.query(`SET search_path TO ${schema}`)
    for (const f of ['01_catalogo.sql', '10_clientes.sql', '20_vendas.sql', '30_estoque.sql', '31_estoque_vendas.sql']) await c.query(await readFile(new URL(`../../db/init/${f}`, import.meta.url), 'utf8'))
    categoriaId = (await c.query("SELECT id FROM categorias WHERE slug='acessorios'")).rows[0].id
    autorId = (await c.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Admin fixture','admin@estoque.example','hash-fixture','admin') RETURNING id")).rows[0].id
    await c.query("INSERT INTO sessoes(token_hash,cliente_id,expira_em) VALUES($1,$2,now()+interval '1 hour')", [hashToken(token), autorId])
    const u = new URL(url); u.searchParams.set('options', `-c search_path=${schema}`); process.env.DATABASE_URL = u.toString()
    const { app } = await import('../../src/app.ts')
    pool = (await import('../../src/config/db.ts')).db
    origin = (await import('../../src/config/env.ts')).env.corsOrigin
    limite = (await import('../../src/middlewares/rateLimit.ts')).limiteLogin
    repository = (await import('../../src/modulos/estoque/estoque.repository.ts')).estoqueRepository
    servidor = app.listen(0, '127.0.0.1'); await once(servidor, 'listening')
    api = `http://127.0.0.1:${servidor.address().port}/api`
  })
  beforeEach(() => limite.resetKey('127.0.0.1'))
  afterEach(() => mock.restoreAll())
  after(async () => {
    try { if (servidor) await new Promise(r => servidor.close(r)); if (pool) await pool.end() }
    finally { if (c) { try { await c.query(`DROP SCHEMA ${schema} CASCADE`) } finally { await c.end() } } }
  })
  const headers = () => ({ 'Content-Type': 'application/json', Origin: origin, Cookie: `sid=${token}` })
  const criar = (campos = {}, extras = {}) => fetch(api + '/produtos', { method: 'POST', headers: { ...headers(), ...extras }, body: JSON.stringify({ categoriaId, nome: `Produto ${randomUUID()}`, preco: 1990, ...campos }) })
  const saldo = async id => (await c.query('SELECT estoque FROM produtos WHERE id=$1', [id])).rows[0].estoque
  async function foto() {
    return (await c.query('SELECT (SELECT count(*)::int FROM produtos) AS produtos,(SELECT count(*)::int FROM operacoes_estoque) AS operacoes,(SELECT count(*)::int FROM movimentacoes_estoque) AS movimentos')).rows[0]
  }
  it('cria produto disponível com entrada inicial, motivo, autor e saldo conferido', async () => {
    const r = await criar({ estoqueInicial: 17 }); assert.equal(r.status, 201)
    const produto = await r.json(); assert.equal(produto.emEstoque, true); assert.equal(await saldo(produto.id), 17)
    const { rows } = await c.query('SELECT m.*,o.autor_id,o.origem FROM movimentacoes_estoque m JOIN operacoes_estoque o ON o.id=m.operacao_id WHERE m.produto_id=$1', [produto.id])
    assert.equal(rows.length, 1); const m = rows[0]
    assert.deepEqual([m.tipo,m.quantidade,m.delta,m.saldo_anterior,m.saldo_atual,m.autor_id,m.origem], ['entrada',17,17,0,17,autorId,'admin'])
    assert.equal(m.motivo, 'Estoque inicial no cadastro do produto.')
    const consulta = await fetch(api + `/estoque/${produto.id}`, { headers: headers() })
    assert.equal((await consulta.json()).saldoAtual, 17)
  })
  it('omissão ou zero mantém saldo zero sem movimento fictício', async () => {
    for (const campos of [{}, { estoqueInicial: 0 }]) {
      const r = await criar(campos); assert.equal(r.status, 201)
      const p = await r.json(); assert.equal(p.emEstoque, false); assert.equal(await saldo(p.id), 0)
      assert.equal((await c.query('SELECT count(*)::int AS n FROM movimentacoes_estoque WHERE produto_id=$1', [p.id])).rows[0].n, 0)
    }
  })
  it('recusa quantidades negativas, fracionárias, texto, nulo e fora do limite sem gravar', async () => {
    for (const estoqueInicial of [-1, 1.5, '5', null, 2147483648]) {
      const antes = await foto(); const r = await criar({ estoqueInicial })
      assert.equal(r.status, 400); assert.ok((await r.json()).detalhes.estoqueInicial)
      assert.deepEqual(await foto(), antes)
    }
  })
  it('falha no histórico reverte produto, ficha, operação e saldo na mesma transação', async () => {
    const antes = await foto()
    const aquarioId = (await c.query("SELECT id FROM categorias WHERE slug='aquarios'")).rows[0].id
    const fichas = (await c.query('SELECT count(*)::int AS n FROM aquarios')).rows[0].n
    mock.method(repository, 'inserirMovimento', async () => { throw new Error('Falha de histórico da fixture') })
    mock.method(console, 'error', () => {})
    const r = await criar({ categoriaId: aquarioId, estoqueInicial: 9, ficha: { tipo: 'aquarios', dados: { volumeLitros: 40, comprimentoCm: 50, larguraCm: 25, alturaCm: 32, material: 'vidro', tipoAgua: 'doce' } } })
    assert.equal(r.status, 500); assert.deepEqual(await foto(), antes)
    assert.equal((await c.query('SELECT count(*)::int AS n FROM aquarios')).rows[0].n, fichas)
  })
  it('mantém a entrada posterior idempotente e rejeita mudar estoque pelo PATCH comum', async () => {
    const p = await (await criar({ estoqueInicial: 5 })).json(), chave = randomUUID()
    for (let i=0; i<2; i++) {
      const r = await fetch(api+'/estoque/movimentacoes', { method:'POST',headers:{...headers(),'Idempotency-Key':chave},body:JSON.stringify({produtoId:p.id,tipo:'entrada',quantidade:3,motivo:'Reposição'}) })
      assert.equal(r.status,201); assert.equal((await r.json()).saldoAtual,8)
    }
    const r = await fetch(api+`/produtos/${p.id}`, {method:'PATCH',headers:headers(),body:JSON.stringify({estoqueInicial:20})})
    assert.equal(r.status,400); assert.equal(await saldo(p.id),8)
    assert.equal((await c.query('SELECT sum(delta)::int AS n FROM movimentacoes_estoque WHERE produto_id=$1',[p.id])).rows[0].n,8)
  })
  it('não permite cadastro com quantidade sem autenticação', async () => {
    const antes = await foto()
    assert.equal((await criar({ estoqueInicial: 10 }, { Cookie: '' })).status, 401)
    assert.deepEqual(await foto(), antes)
  })
})
