import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { after, before, beforeEach, describe, it } from 'node:test'
import pg from 'pg'

const executar = promisify(execFile)
const url = process.env.TEST_DATABASE_URL

describe('Persistência da senha administrativa — PostgreSQL real', { skip: !url && 'Defina TEST_DATABASE_URL para o banco descartável.' }, () => {
  const schema = `login_${randomUUID().replaceAll('-', '')}`
  const email = 'admin.persistencia@fixture.example', senha = '  Senha-Fictícia-Ç-123!  '
  let cliente, pool, servidor, origem, origemCors, auth, limite, admin, urlApp, hashInicial, atualizadoInicial
  let criado = false
  const estadoSenha = async () => (await cliente.query('SELECT senha_hash, atualizado_em FROM clientes WHERE email=$1', [email])).rows[0]

  before(async () => {
    cliente = new pg.Client({ connectionString: url }); await cliente.connect()
    await cliente.query(`CREATE SCHEMA ${schema}`); criado = true
    await cliente.query(`SET search_path TO ${schema}`)
    await cliente.query(await readFile(new URL('../../db/init/10_clientes.sql', import.meta.url), 'utf8'))
    const conexao = new URL(url); conexao.searchParams.set('options', `-c search_path=${schema}`)
    urlApp = conexao.toString(); process.env.DATABASE_URL = urlApp
    const { app } = await import('../../src/app.ts')
    pool = (await import('../../src/config/db.ts')).db
    auth = (await import('../../src/modulos/auth/auth.service.ts')).authService
    limite = (await import('../../src/middlewares/rateLimit.ts')).limiteLogin
    origemCors = (await import('../../src/config/env.ts')).env.corsOrigin
    admin = await auth.criarAdmin({ nome: 'Admin de teste', email: ` ${email.toUpperCase()} `, senha })
    const registro = await estadoSenha()
    hashInicial = registro.senha_hash; atualizadoInicial = registro.atualizado_em.getTime()
    servidor = app.listen(0, '127.0.0.1'); await once(servidor, 'listening')
    origem = `http://127.0.0.1:${servidor.address().port}`
  })
  beforeEach(() => limite.resetKey('127.0.0.1'))
  after(async () => {
    try {
      if (servidor) await new Promise(r => servidor.close(r))
      if (pool) await pool.end()
    } finally {
      if (cliente) {
        try { if (criado) await cliente.query(`DROP SCHEMA ${schema} CASCADE`) }
        finally { await cliente.end() }
      }
    }
  })
  async function confirmarSemAlteracao() {
    const r = await estadoSenha()
    // Comparação booleana para nunca exibir o hash, nem em uma falha do teste.
    assert.ok(r.senha_hash === hashInicial, 'O login não deve substituir o hash salvo.')
    assert.equal(r.atualizado_em.getTime(), atualizadoInicial)
  }
  function pedir(caminho, { body, cookie } = {}) {
    return fetch(origem + caminho, {
      method: body === undefined && caminho.endsWith('/sessao') ? 'GET' : 'POST',
      headers: { Origin: origemCors, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
    })
  }
  const login = (valor = senha) => pedir('/api/auth/login', { body: { email: ` ${email.toUpperCase()} `, senha: valor } })

  it('salva Argon2id e aceita seis entradas/saídas sem alterar a senha', async () => {
    assert.ok(hashInicial.startsWith('$argon2id$')); assert.ok(hashInicial !== senha)
    for (let i = 0; i < 6; i++) {
      const resposta = await login(); assert.equal(resposta.status, 200)
      const dados = await resposta.json()
      assert.equal(dados.id, admin.id); assert.equal(dados.papel, 'admin')
      assert.equal('senhaHash' in dados, false); assert.equal('senha_hash' in dados, false)
      const cookie = resposta.headers.get('set-cookie').split(';')[0]
      assert.equal((await pedir('/api/auth/sessao', { cookie })).status, 200)
      assert.equal((await pedir('/api/auth/logout', { cookie })).status, 204)
      assert.equal((await pedir('/api/auth/sessao', { cookie })).status, 401)
      await confirmarSemAlteracao()
    }
  })
  it('preserva espaços e Unicode; erro de digitação não modifica o registro', async () => {
    const errada = await login(senha.trim())
    assert.equal(errada.status, 401)
    assert.deepEqual(await errada.json(), { erro: 'Email ou senha incorretos.' })
    assert.equal((await login()).status, 200); await confirmarSemAlteracao()
  })
  it('criar-admin repetido com outra senha não redefine a conta existente', async () => {
    await assert.rejects(auth.criarAdmin({ nome: 'Outro nome', email, senha: 'Outra-Ficticia-123!' }), e => e.statusCode === 409)
    await confirmarSemAlteracao(); assert.equal((await login()).status, 200)
  })
  it('sessão vencida permite nova entrada sem trocar a senha', async () => {
    await cliente.query("UPDATE sessoes SET expira_em=now()-interval '1 second' WHERE cliente_id=$1", [admin.id])
    assert.equal((await login()).status, 200); await confirmarSemAlteracao()
  })
  it('um processo novo autentica a mesma senha persistida no banco', async () => {
    const codigo = `
      const {authService}=await import('./src/modulos/auth/auth.service.ts');
      const {db}=await import('./src/config/db.ts');
      try {
        const r=await authService.login({email:process.env.LOGIN_EMAIL_FIXTURE,senha:process.env.LOGIN_SENHA_FIXTURE},{ip:null,userAgent:null});
        console.log(JSON.stringify({ok:r.cliente.papel==='admin'}));
      } catch { console.error('Falha no processo isolado.');process.exitCode=1; }
      finally {await db.end();}
    `
    const { stdout } = await executar(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', codigo], {
      cwd: new URL('../../', import.meta.url), timeout: 15000,
      env: { PATH: process.env.PATH, NODE_ENV: 'test', DATABASE_URL: urlApp, LOGIN_EMAIL_FIXTURE: email, LOGIN_SENHA_FIXTURE: senha },
    })
    assert.deepEqual(JSON.parse(stdout), { ok: true }); await confirmarSemAlteracao()
  })
})
