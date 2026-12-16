import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { readFile,readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { before,after,afterEach,describe,it,mock } from 'node:test'
import pg from 'pg'
import { sqlSemTransacaoExterna } from '../../src/utils/sqlMigracao.ts'

const executar=promisify(execFile), url=process.env.TEST_DATABASE_URL
describe('Operação segura — migração, fila e privilégios em banco descartável', {skip:!url},() => {
  const nome=`operacao_${randomUUID().replaceAll('-','')}`, papel=`app_${randomUUID().replaceAll('-','')}`
  let admin,c,pool,worker,canal,fila,clienteId,vendaId
  before(async () => {
    assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname),'Este teste só aceita banco local descartável')
    admin=new pg.Client({connectionString:url});await admin.connect();await admin.query(`CREATE DATABASE ${nome}`)
    const u=new URL(url);u.pathname=`/${nome}`
    c=new pg.Client({connectionString:u.toString()});await c.connect()
    const pasta=new URL('../../db/init/',import.meta.url)
    for(const f of (await readdir(pasta)).filter(f=>f.endsWith('.sql')).sort()) {
      await c.query(sqlSemTransacaoExterna(await readFile(new URL(f,pasta),'utf8')))
    }
    process.env.DATABASE_URL=u.toString();delete process.env.EMAIL_API_KEY;delete process.env.GATEWAY_ACCESS_TOKEN
    pool=(await import('../../src/config/db.ts')).db
    const n=await import('../../src/modulos/vendas/vendaNotificacoes.ts');worker=n.processarAvisosPendentes;canal=n.canalEmail
    fila=(await import('../../src/modulos/vendas/notificacao.repository.ts')).notificacaoRepository
    clienteId=(await c.query("INSERT INTO clientes(nome,email,senha_hash) VALUES('Cliente fixture','cliente@operacao.example','hash') RETURNING id")).rows[0].id
    vendaId=(await c.query(`INSERT INTO vendas(cliente_id,subtotal,frete,total,tipo_entrega,entrega_destinatario,entrega_telefone,prazo_entrega_dias)
      VALUES($1,100,0,100,'retirada','Cliente fixture','32999990000',0) RETURNING id`,[clienteId])).rows[0].id
  })
  afterEach(()=>mock.restoreAll())
  after(async () => {
    if(pool)await pool.end();if(c)await c.end()
    if(admin){await admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);await admin.query(`DROP ROLE IF EXISTS ${papel}`);await admin.end()}
  })
  async function historico(status='paga',anterior='aguardando_pagamento',origem='gateway') {
    return c.query(`INSERT INTO historico_status_venda(venda_id,status_anterior,status_novo,origem) VALUES($1,$2,$3,$4)`,[vendaId,anterior,status,origem])
  }
  async function scriptPython(expressao) {
    const arquivo=fileURLToPath(new URL('../../scripts/operacao_producao.py',import.meta.url))
    return (await executar('python3',['-c',`import importlib.util; from pathlib import Path; s=importlib.util.spec_from_file_location('operacao',${JSON.stringify(arquivo)}); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(${expressao})`])).stdout
  }
  it('papel de execução lê/escreve, mas não cria tabelas nem assume o administrador',async () => {
    const sql=await scriptPython(`m.sql_usuario(${JSON.stringify(papel)},${JSON.stringify(nome)},'a'*64)`)
    await c.query(sql)
    const u=new URL(url);u.pathname=`/${nome}`;u.username=papel;u.password='a'.repeat(64)
    const restrito=new pg.Client({connectionString:u.toString()});await restrito.connect()
    try {
      assert.equal((await restrito.query('SELECT rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0].rolsuper,false)
      await restrito.query("UPDATE clientes SET nome='Cliente fixture' WHERE id=$1",[clienteId])
      await assert.rejects(restrito.query('CREATE TABLE indevida(id int)'),e=>e.code==='42501')
      await assert.rejects(restrito.query(`SET ROLE ${new URL(url).username}`),e=>e.code==='42501')
    } finally {await restrito.end()}
  })
  it('rollback do histórico não deixa aviso órfão; expiração sem pagamento não avisa',async () => {
    await c.query('BEGIN');await historico();await c.query('ROLLBACK')
    assert.equal((await c.query('SELECT count(*)::int AS n FROM notificacoes_pedido')).rows[0].n,0)
    await historico('cancelada','aguardando_pagamento','sistema');assert.equal((await c.query('SELECT count(*)::int AS n FROM notificacoes_pedido')).rows[0].n,0)
  })
  it('falha persiste, nova execução reenvia; duas instâncias não enviam juntas',async () => {
    await historico();const mensagens=[]
    mock.method(canal,'enviar',async () => {throw new Error('Indisponibilidade simulada')})
    mock.method(console,'error',()=>{})
    await worker(1)
    let aviso=(await c.query('SELECT * FROM notificacoes_pedido')).rows[0]
    assert.equal(aviso.tentativas,1);assert.equal(aviso.encerrada_em,null);assert.ok(aviso.mensagem)
    await c.query("UPDATE notificacoes_pedido SET proxima_tentativa=now()-interval '1 second'")
    mock.method(canal,'enviar',async m=>{mensagens.push(m);await new Promise(r=>setTimeout(r,30))})
    await Promise.all([worker(1),worker(1)])
    assert.equal(mensagens.length,1)
    aviso=(await c.query('SELECT * FROM notificacoes_pedido')).rows[0]
    assert.ok(aviso.enviada_em);assert.equal(aviso.mensagem,null)
    await worker(1);assert.equal(mensagens.length,1)
  })
  it('anonimização remove o conteúdo pendente e impede envio',async () => {
    await historico('entregue','pronta_retirada')
    const a=await fila.reservar();await fila.guardarMensagem(a,{para:'cliente@operacao.example',assunto:'Aviso',texto:'Fixture'})
    await c.query("UPDATE clientes SET nome='Cliente removido',email=NULL,senha_hash=NULL,ativo=false,anonimizado_em=now() WHERE id=$1",[clienteId])
    const pendente=(await c.query('SELECT mensagem,encerrada_em FROM notificacoes_pedido WHERE id=$1',[a.id])).rows[0]
    assert.equal(pendente.mensagem,null);assert.ok(pendente.encerrada_em)
  })
})
