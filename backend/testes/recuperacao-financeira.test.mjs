import assert from 'node:assert/strict'
import { afterEach, beforeEach, it, mock } from 'node:test'
import { env } from '../src/config/env.ts'
import { gatewayPix, gatewayCartao } from '../src/modulos/pagamentos/gateway.ts'
import { pagamentoRepository } from '../src/modulos/pagamentos/pagamento.repository.ts'
import { pagamentoService } from '../src/modulos/pagamentos/pagamento.service.ts'

const original = env.gatewayAccessToken
beforeEach(() => {
  // Qualquer tentativa de rede não simulada deve falhar antes de sair da máquina.
  mock.method(globalThis,'fetch',async () => { throw new Error('Rede não autorizada no teste') })
  mock.method(console,'error',() => {})
})
afterEach(() => { mock.restoreAll(); env.gatewayAccessToken=original })

it('Pix sem ID: busca somente por GET/externalId, valida valor/metadata e não cria cobrança', async () => {
  env.gatewayAccessToken='abc_dev_fixture_recuperacao'
  const chamadas=[]
  mock.method(globalThis,'fetch',async (url,opts) => {
    chamadas.push([String(url),opts.method])
    return Response.json({ success:true,data:[{id:'pix_char_fixture',externalId:'pagamento-42',
      amount:1234,status:'PAID',metadata:{pagamentoId:42,vendaId:7}}] })
  })
  assert.equal((await gatewayPix.recuperarCobrancaPix(42,7,1234)).status,'aprovado')
  assert.deepEqual(chamadas,[['https://api.abacatepay.com/v2/transparents/list?externalId=pagamento-42&limit=100','GET']])
  await assert.rejects(gatewayPix.recuperarCobrancaPix(42,8,1234))
  await assert.rejects(gatewayPix.recuperarCobrancaPix(42,7,100))
})

it('Pix: resposta duplicada ou metadata ausente não vincula cobrança', async () => {
  env.gatewayAccessToken='abc_dev_fixture_recuperacao'
  const cob={id:'pix_char_fixture',externalId:'pagamento-42',amount:1234,status:'PAID',metadata:{pagamentoId:42,vendaId:7}}
  for (const data of [[cob,cob],[{...cob,metadata:{}}]]) {
    mock.method(globalThis,'fetch',async () => Response.json({success:true,data}))
    await assert.rejects(gatewayPix.recuperarCobrancaPix(42,7,1234))
  }
})

it('conciliação recupera também tentativas canceladas, sem fazer POST nem sobrescrever vínculo concorrente', async () => {
  mock.method(pagamentoRepository,'reservarSemCobranca',async () => [
    {id:42,vendaId:7,valor:1234,metodo:'pix',referencia:null},
    {id:43,vendaId:8,valor:4567,metodo:'cartao',referencia:'referencia-fixture'}])
  mock.method(pagamentoRepository,'reservarEventosPendentes',async () => [])
  mock.method(pagamentoRepository,'reservarReconciliacao',async () => [])
  const consultas=[]
  mock.method(gatewayPix,'recuperarCobrancaPix',async () => ({cobrancaId:'pix_char_fixture',valor:1234,
    externalId:'pagamento-42',vendaId:7,pagamentoId:42,status:'aprovado'}))
  mock.method(gatewayCartao,'recuperarCheckout',async () => ({cobrancaId:'bill_fixture',valor:4567,
    externalId:'referencia-fixture',vendaId:8,pagamentoId:43,status:'aprovado'}))
  mock.method(pagamentoRepository,'vincularCobranca',async (...args) => { consultas.push(args);return null })
  mock.method(gatewayPix,'criarCobrancaPix',async () => {throw new Error('Não pode criar')})
  assert.deepEqual(await pagamentoService.reconciliar(),{consultadas:0,erros:0})
  assert.deepEqual(consultas,[[42,7,1234,'pix_char_fixture'],[43,8,4567,'bill_fixture']])
})
