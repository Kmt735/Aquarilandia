import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { listarPedidosAdmin, obterPedidoAdmin, atualizarPedidoAdmin } from '../src/services/admin-pedidos.js'
const fetchOriginal = globalThis.fetch
const responder = body => new Response(JSON.stringify(body), { headers: { 'Content-Type':'application/json' } })
afterEach(() => { globalThis.fetch = fetchOriginal })

test('merge: busca e agrupamento consultam todas as páginas, sem perder os filtros de B2', async () => {
  const chamadas = []
  const item = (id,status) => ({id,status,tipoEntrega:'retirada',total:1000,clienteNome:'Pessoa fictícia',quantidadeItens:1,criadoEm:'2026-11-19T12:00:00Z'})
  globalThis.fetch = async url => {
    chamadas.push(url)
    const pagina = Number(new URL(url,'http://fixture').searchParams.get('pagina'))
    return responder({dados:pagina===1 ? [item(1,'paga'),item(2,'cancelada')] : [item(3,'aguardando_pagamento')],total:3,pagina,limite:100})
  }
  const lista = await listarPedidosAdmin({filtro:'abertos',busca:'Pessoa',pagina:2,limite:1})
  assert.equal(chamadas.length,2); assert.equal(lista.total,2); assert.equal(lista.itens[0].id,3)
})

test('merge: detalhe mantém DTO de B2 e centavos; edição não envia campos de pagamento', async () => {
  const chamadas = []
  const pedido = {id:9,status:'paga',total:3980,subtotal:3980,frete:0,tipoEntrega:'retirada',itens:[{produtoId:7,nomeProduto:'Produto fictício',precoUnitario:1990,quantidade:2,subtotal:3980}],pagamentos:[],historico:[],pagamento:{status:'aprovado',mensagem:'Confirmado'}}
  globalThis.fetch = async (url,opcoes) => { chamadas.push([url,opcoes]); return responder(pedido) }
  const detalhe = await obterPedidoAdmin(9)
  assert.equal(detalhe.financeiro.status,'aprovado'); assert.equal(detalhe.itens[0].preco,1990)
  assert.equal(detalhe.itens[0].qtd,2); assert.equal(detalhe.itens[0].centavos,true)
  await atualizarPedidoAdmin(9,{status:'em_separacao',rastreio:'',pagamento:'inventado'})
  assert.equal(chamadas[1][0],'/api/vendas/9/status')
  assert.deepEqual(JSON.parse(chamadas[1][1].body),{status:'em_separacao'})
})
