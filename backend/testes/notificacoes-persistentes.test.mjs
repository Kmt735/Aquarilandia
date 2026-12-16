import assert from 'node:assert/strict'
import { afterEach, beforeEach, it, mock } from 'node:test'
import { canalEmail, processarAvisosPendentes } from '../src/modulos/vendas/vendaNotificacoes.ts'
import { notificacaoRepository as fila } from '../src/modulos/vendas/notificacao.repository.ts'
import { vendaRepository } from '../src/modulos/vendas/venda.repository.ts'
import { clienteRepository } from '../src/modulos/clientes/cliente.repository.ts'

let aviso, guardadas, enviadas, encerradas, falhas
beforeEach(() => {
  aviso={id:'42',vendaId:7,status:'paga',tentativas:1,reserva:'reserva-fixture',mensagem:null}
  guardadas=[];enviadas=[];encerradas=[];falhas=[]
  mock.method(fila,'liberarEsgotadas',async () => {})
  mock.method(fila,'reservar',async () => aviso)
  mock.method(fila,'guardarMensagem',async (_a,m) => {guardadas.push(m);return true})
  mock.method(fila,'encerrar',async (_a,sucesso) => {encerradas.push(sucesso)})
  mock.method(fila,'falhar',async a => {falhas.push(a.id)})
  mock.method(vendaRepository,'buscarParaNotificacao',async () => ({clienteId:1,codigoRastreio:null,pagamentoDevolvido:false}))
  mock.method(clienteRepository,'buscarParaAdmin',async () => ({nome:'Cliente fictício',email:'cliente@fixture.example'}))
  mock.method(canalEmail,'enviar',async m => {enviadas.push(m)})
  mock.method(globalThis,'fetch',async () => {throw new Error('Rede externa bloqueada')})
  mock.method(console,'error',() => {})
})
afterEach(() => mock.restoreAll())

it('grava conteúdo antes do envio e usa chave idempotente estável',async () => {
  await processarAvisosPendentes(1)
  assert.equal(guardadas.length,1);assert.equal(enviadas[0].chaveIdempotencia,'pedido-aviso-42')
  assert.deepEqual(encerradas,[true]);assert.deepEqual(falhas,[])
})
it('falha do provedor preserva o aviso para nova tentativa',async () => {
  mock.method(canalEmail,'enviar',async () => {throw new Error('falha de fixture')})
  await processarAvisosPendentes(1)
  assert.deepEqual(falhas,['42']);assert.deepEqual(encerradas,[])
})
it('reenvio conserva conteúdo e chave, mesmo que o nome tenha mudado',async () => {
  aviso.mensagem={para:'cliente@fixture.example',assunto:'Assunto original',texto:'Conteúdo original'}
  await processarAvisosPendentes(1)
  assert.deepEqual(enviadas,[{...aviso.mensagem,chaveIdempotencia:'pedido-aviso-42'}]);assert.deepEqual(guardadas,[])
})
it('não envia após anonimização nem para um e-mail que não pertence mais à conta',async () => {
  for (const email of [null,'outro@fixture.example']) {
    mock.method(clienteRepository,'buscarParaAdmin',async () => ({nome:'Cliente',email}))
    aviso.mensagem={para:'cliente@fixture.example',assunto:'Assunto',texto:'Conteúdo'}
    await processarAvisosPendentes(1)
  }
  assert.deepEqual(enviadas,[]);assert.deepEqual(encerradas,[false,false])
})
it('não envia quando perde a reserva durante a preparação',async () => {
  mock.method(fila,'guardarMensagem',async () => false)
  await processarAvisosPendentes(1)
  assert.deepEqual(enviadas,[])
})
