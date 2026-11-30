import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { after, before, describe, it, mock } from 'node:test'
import pg from 'pg'
import { hashToken } from '../../src/modulos/auth/sessao.ts'

const urlTeste = process.env.TEST_DATABASE_URL
describe('Orçamentos — HTTP com sessões e papéis reais no PostgreSQL', {
  skip: !urlTeste && 'Defina TEST_DATABASE_URL para verificar sessões reais no PostgreSQL.',
}, () => {
  const schema = `teste_orcamentos_${randomUUID().replaceAll('-', '')}`
  const usuarios = new Map(), tokens = new Map()
  const fixture = { nome: 'Pessoa Fictícia Restrita', telefone: '32999999999', servico: 'Outro', mensagem: 'Mensagem confidencial sintética' }
  let cliente, pool, servidor, origem, origemCors, criado, schemaCriado = false
  before(async () => {
    cliente = new pg.Client({ connectionString: urlTeste }); await cliente.connect()
    await cliente.query(`CREATE SCHEMA ${schema}`); schemaCriado = true
    await cliente.query(`SET search_path TO ${schema}`)
    await cliente.query(await readFile(new URL('../../db/init/10_clientes.sql', import.meta.url), 'utf8'))
    await cliente.query(await readFile(new URL('../../db/init/15_orcamentos.sql', import.meta.url), 'utf8'))
    for (const [chave, papel, ativo, validade] of [
      ['admin', 'admin', true, '1 hour'], ['cliente', 'cliente', true, '1 hour'],
      ['inativo', 'admin', false, '1 hour'], ['expirado', 'admin', true, '-1 hour'],
      ['mutavel', 'admin', true, '1 hour'], ['revogavel', 'admin', true, '1 hour'],
    ]) {
      const { rows } = await cliente.query('INSERT INTO clientes (nome,email,senha_hash,papel,ativo) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [chave, `${chave}@teste.example`, 'hash-fixture-sem-login', papel, ativo])
      usuarios.set(chave, rows[0].id)
      const token = randomUUID(); tokens.set(chave, token)
      await cliente.query('INSERT INTO sessoes (token_hash,cliente_id,expira_em) VALUES ($1,$2,now()+$3::interval)',
        [hashToken(token), rows[0].id, validade])
    }
    const urlAplicacao = new URL(urlTeste)
    urlAplicacao.searchParams.set('options', `-c search_path=${schema}`)
    process.env.DATABASE_URL = urlAplicacao.toString()
    const { app } = await import('../../src/app.ts')
    const { db } = await import('../../src/config/db.ts')
    pool = db
    const { env } = await import('../../src/config/env.ts')
    origemCors = env.corsOrigin
    servidor = app.listen(0, '127.0.0.1'); await once(servidor, 'listening')
    origem = `http://127.0.0.1:${servidor.address().port}`
    const resposta = await fetch(`${origem}/api/orcamentos`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origemCors }, body: JSON.stringify(fixture) })
    assert.equal(resposta.status, 201); criado = await resposta.json()
  })
  after(async () => {
    try {
      if (servidor) await new Promise((resolve) => servidor.close(resolve))
      if (pool) await pool.end()
    } finally {
      if (cliente) {
        try { if (schemaCriado) await cliente.query(`DROP SCHEMA ${schema} CASCADE`) }
        finally { await cliente.end() }
      }
    }
  })
  function requisitar(sessao = null, method = 'GET', caminho = '/api/orcamentos') {
    const headers = {}
    if (sessao) headers.Cookie = `sid=${tokens.get(sessao) ?? sessao}`
    // Lote 14a (R-06): a escrita leva Origin, que agora é conferido ANTES da guarda (o caso sem Origin é o do PATCH)
    if (method !== 'GET') headers.Origin = origemCors
    return fetch(`${origem}${caminho}`, { method, headers })
  }
  async function negar(resposta, status) {
    assert.equal(resposta.status, status)
    const corpo = await resposta.json()
    assert.deepEqual(corpo, { erro: status === 401 ? 'Faça login para continuar.' : 'Acesso permitido somente para administradores.' })
    for (const valor of [...Object.values(fixture), criado.id]) assert.equal(JSON.stringify(corpo).includes(valor), false)
  }

  for (const [descricao, sessao, status] of [['visitante', null, 401], ['token inventado', 'inventado', 401],
    ['sessão vencida', 'expirado', 401], ['conta inativa', 'inativo', 401], ['cliente', 'cliente', 403]]) {
    it(`${descricao} não recebe dados pessoais`, async () => negar(await requisitar(sessao), status))
  }
  it('admin obtém somente os campos administrativos e a resposta não deve ser armazenada em cache', async () => {
    const resposta = await requisitar('admin')
    assert.equal(resposta.status, 200); assert.equal(resposta.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await resposta.json(), { dados: [criado], total: 1, pagina: 1, limite: 20 })
    assert.deepEqual(Object.keys(criado).sort(), ['id', 'criadoEm', 'atualizadoEm', 'nome', 'telefone', 'servico', 'mensagem', 'status'].sort())
  })
  it('rebaixar o papel no banco bloqueia o mesmo cookie imediatamente; promover novamente restaura o acesso', async () => {
    assert.equal((await requisitar('mutavel')).status, 200)
    await cliente.query("UPDATE clientes SET papel='cliente' WHERE id=$1", [usuarios.get('mutavel')])
    await negar(await requisitar('mutavel'), 403)
    await cliente.query("UPDATE clientes SET papel='admin' WHERE id=$1", [usuarios.get('mutavel')])
    assert.equal((await requisitar('mutavel')).status, 200)
    await cliente.query('UPDATE clientes SET ativo=false WHERE id=$1', [usuarios.get('mutavel')])
    await negar(await requisitar('mutavel'), 401)
  })
  it('revogar a sessão no banco invalida o acesso com o mesmo token', async () => {
    assert.equal((await requisitar('revogavel')).status, 200)
    await cliente.query('DELETE FROM sessoes WHERE cliente_id=$1', [usuarios.get('revogavel')])
    await negar(await requisitar('revogavel'), 401)
  })
  it('POST continua público sem depender de sessão ou de o banco de sessões estar disponível', async () => {
    await cliente.query('ALTER TABLE sessoes RENAME TO sessoes_indisponiveis')
    try {
      const resposta = await fetch(`${origem}/api/orcamentos`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origemCors, Cookie: 'sid=invalido' }, body: JSON.stringify({ ...fixture, nome: 'Outra pessoa sintética' }) })
      assert.equal(resposta.status, 201)
      assert.equal((await resposta.json()).nome, 'Outra pessoa sintética')
    } finally { await cliente.query('ALTER TABLE sessoes_indisponiveis RENAME TO sessoes') }
  })
  for (const [method, sufixo] of [['GET', '/um-id'], ['DELETE', '/um-id']]) {
    it(`${method} /orcamentos${sufixo} tem guarda administrativa, mas o CRUD segue ausente`, async () => {
      const caminho = `/api/orcamentos${sufixo}`
      await negar(await requisitar(null, method, caminho), 401)
      await negar(await requisitar('cliente', method, caminho), 403)
      assert.equal((await requisitar('admin', method, caminho)).status, 404)
      const lista = (await (await requisitar('admin')).json()).dados
      assert.deepEqual(lista.find((item) => item.id === criado.id), criado)
    })
  }
  it('falha real de sessão responde 500 genérico sem entregar a lista', async () => {
    const log = mock.method(console, 'error', () => {})
    await cliente.query('ALTER TABLE sessoes RENAME TO sessoes_indisponiveis')
    try {
      const resposta = await requisitar('admin')
      assert.equal(resposta.status, 500)
      assert.deepEqual(await resposta.json(), { erro: 'Erro interno do servidor' })
    } finally {
      await cliente.query('ALTER TABLE sessoes_indisponiveis RENAME TO sessoes'); log.mock.restore()
    }
  })
  // PATCH real no PostgreSQL. Fica no fim porque muda o status do orçamento comparado nos casos acima.
  function alterar(sessao, id, body, { comOrigem = true } = {}) {
    const headers = { 'Content-Type': 'application/json' }
    if (sessao) headers.Cookie = `sid=${tokens.get(sessao) ?? sessao}`
    if (comOrigem) headers.Origin = origemCors
    return fetch(`${origem}/api/orcamentos/${id}`, { method: 'PATCH', headers, body: JSON.stringify(body) })
  }
  const linha = async () => (await cliente.query(
    'SELECT nome, telefone, status, criado_em < atualizado_em AS mudou FROM orcamentos WHERE id = $1', [criado.id])).rows[0]
  it('PATCH: visitante 401, cliente 403 e admin sem Origin 403, sem mudar o banco', async () => {
    const antes = await linha()
    await negar(await alterar(null, criado.id, { status: 'concluido' }), 401)
    await negar(await alterar('cliente', criado.id, { status: 'concluido' }), 403)
    const semOrigem = await alterar('admin', criado.id, { status: 'concluido' }, { comOrigem: false })
    assert.equal(semOrigem.status, 403)
    assert.deepEqual(await semOrigem.json(), { erro: 'Origem da requisição não permitida.' })
    assert.deepEqual(await linha(), antes)
  })
  it('PATCH: admin muda o status no banco, sem tocar em nome e telefone', async () => {
    const resposta = await alterar('admin', criado.id, { status: 'em_atendimento' })
    assert.equal(resposta.status, 200)
    const corpo = await resposta.json()
    assert.equal(corpo.status, 'em_atendimento'); assert.ok(new Date(corpo.atualizadoEm) > new Date(corpo.criadoEm))
    assert.deepEqual(await linha(), { nome: fixture.nome, telefone: fixture.telefone, status: 'em_atendimento', mudou: true })
    const filtrada = await (await requisitar('admin', 'GET', '/api/orcamentos?status=em_atendimento')).json()
    assert.deepEqual(filtrada.dados.map((item) => item.id), [criado.id]); assert.equal(filtrada.total, 1)
  })
  it('PATCH: status inválido 422, id inválido 400 e inexistente 404, sem mudar o banco', async () => {
    const antes = await linha()
    for (const status of ['aprovado', ' novo ', undefined]) {
      const resposta = await alterar('admin', criado.id, { status })
      assert.equal(resposta.status, 422)
      assert.deepEqual((await resposta.json()).detalhes, { status: 'Escolha um status válido: novo, em_atendimento ou concluido.' })
    }
    assert.equal((await alterar('admin', 'um-id', { status: 'novo' })).status, 400)
    const inexistente = await alterar('admin', 999999, { status: 'novo' })
    assert.equal(inexistente.status, 404); assert.deepEqual(await inexistente.json(), { erro: 'Orçamento não encontrado.' })
    assert.deepEqual(await linha(), antes)
  })
  it('admin edita dados, preserva identidade e busca com paginação e situação', async () => {
    const antes = await linha()
    const invalida = await alterar('admin', criado.id, { nome: 'Contato atualizado', telefone: '000' })
    assert.equal(invalida.status, 422); assert.deepEqual(await linha(), antes)
    const resposta = await alterar('admin', criado.id, { nome: 'Contato atualizado', telefone: '(32) 98888-7777', servico: 'Manutenção', mensagem: '', id: 999 })
    assert.equal(resposta.status, 200)
    const corpo = await resposta.json()
    assert.equal(corpo.id, criado.id); assert.equal(corpo.nome, 'Contato atualizado')
    assert.equal(corpo.telefone, '32988887777'); assert.equal(corpo.mensagem, null)
    assert.equal(corpo.status, antes.status); assert.equal(corpo.criadoEm, criado.criadoEm)
    for (const busca of ['Contato atualizado', '98888', 'Manutenção']) {
      const lista = await (await requisitar('admin', 'GET', `/api/orcamentos?status=em_atendimento&busca=${encodeURIComponent(busca)}&limite=1`)).json()
      assert.equal(lista.total, 1); assert.equal(lista.dados[0].id, criado.id)
    }
    const vazia = await (await requisitar('admin', 'GET', '/api/orcamentos?busca=%25')).json()
    assert.equal(vazia.total, 0)
    const segundaPagina = await (await requisitar('admin', 'GET', '/api/orcamentos?busca=Contato&limite=1&pagina=2')).json()
    assert.equal(segundaPagina.total, 1); assert.equal(segundaPagina.dados.length, 0)
  })
  it('o CHECK do banco recusa status fora da lista', async () => {
    await assert.rejects(cliente.query("UPDATE orcamentos SET status = 'xyz' WHERE id = $1", [criado.id]),
      (err) => err.code === '23514' && err.constraint === 'ck_orcamentos_status')
  })
  it('locação pública persiste detalhes opcionais e aparece na consulta administrativa existente', async () => {
    const mensagem = 'Centro, recepção, 100 litros, início em dezembro'
    const servicos = await (await fetch(`${origem}/api/servicos`)).json()
    assert.equal(servicos.find(servico => servico.id === 'locacao').nome, 'Locação de aquários')
    const criar = body => fetch(`${origem}/api/orcamentos`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origemCors }, body: JSON.stringify({ ...fixture, ...body }) })
    const resposta = await criar({ servico: 'locacao', mensagem })
    assert.equal(resposta.status, 201)
    const corpo = await resposta.json()
    assert.equal(corpo.servico, 'Locação de aquários')
    assert.equal(corpo.mensagem, mensagem)
    const linha = (await cliente.query('SELECT servico,mensagem,status FROM orcamentos WHERE id=$1', [corpo.id])).rows[0]
    assert.deepEqual(linha, { servico: corpo.servico, mensagem, status: 'novo' })
    const opcional = await criar({ servico: 'Locação de aquários', mensagem: null })
    assert.equal(opcional.status, 201)
    assert.equal((await opcional.json()).mensagem, null)
    const lista = await (await requisitar('admin', 'GET', '/api/orcamentos?busca=Loca%C3%A7%C3%A3o')).json()
    assert.equal(lista.total, 2)
    assert.equal(lista.dados.find(item => item.id === corpo.id).mensagem, mensagem)
    for (const [sessao, status] of [[null, 401], ['cliente', 403]]) {
      const negada = await requisitar(sessao)
      assert.equal(negada.status, status)
      assert.equal((await negada.text()).includes(mensagem), false)
    }
    const antes = (await cliente.query('SELECT count(*)::int AS total FROM orcamentos')).rows[0].total
    assert.equal((await criar({ servico: 'produto' })).status, 422)
    assert.equal((await cliente.query('SELECT count(*)::int AS total FROM orcamentos')).rows[0].total, antes)
  })

})
