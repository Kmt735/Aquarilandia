import { requisitarApi } from './api.js'
import { ErroApi } from './http.js'
import { STATUS_PEDIDO } from '../utils/statusPedido.js'
import { mapearPedido } from './pedidos.js'

const resumoValido = p => Number.isSafeInteger(p?.id) && p.id > 0 && Object.hasOwn(STATUS_PEDIDO, p.status)
  && typeof p.clienteNome === 'string' && Number.isSafeInteger(p.total) && p.total >= 0
  && Number.isSafeInteger(p.quantidadeItens) && p.quantidadeItens >= 0
  && ['retirada', 'propria', 'correios'].includes(p.tipoEntrega) && Number.isFinite(Date.parse(p.criadoEm))

async function consultarPagina(pagina, limite, status) {
  const query = new URLSearchParams({ pagina, limite })
  if (status) query.set('status', status)
  const resposta = await requisitarApi(`/vendas?${query}`)
  if (!Array.isArray(resposta?.dados) || !resposta.dados.every(resumoValido)
    || !Number.isSafeInteger(resposta.total) || resposta.total < 0
    || resposta.pagina !== pagina || resposta.limite !== limite || resposta.total < resposta.dados.length) {
    throw new ErroApi('O servidor enviou uma lista de pedidos inválida. Tente novamente.', {}, 502)
  }
  return resposta
}

export async function listarPedidosAdmin({ status = '', filtro = 'todos', busca = '', pagina = 1, limite = 20 } = {}) {
  const statusServidor = status || ({ pagamento_pendente:'aguardando_pagamento', concluidos:'entregue' }[filtro] ?? '')
  const termo = busca.trim().toLocaleLowerCase('pt-BR')
  // Consulta comum e status exato paginam no servidor; busca/grupos da UI precisam de todas as páginas.
  if (!termo && !['abertos','cancelados'].includes(filtro)) {
    const resposta = await consultarPagina(pagina, limite, statusServidor)
    return { itens:resposta.dados, total:resposta.total, pagina, totalPaginas:Math.max(1,Math.ceil(resposta.total/limite)) }
  }
  const lista = []
  let atual = 1, total
  do {
    const resposta = await consultarPagina(atual++, 100, statusServidor)
    lista.push(...resposta.dados); total = resposta.total
    if (!resposta.dados.length) break
  } while (lista.length < total)
  const itens = lista.filter(p => filtro === 'abertos' ? !['entregue','cancelada'].includes(p.status)
    : filtro === 'cancelados' ? ['cancelada','cancelamento_solicitado'].includes(p.status) : true)
    .filter(p => !termo || `${p.id} ${p.clienteNome}`.toLocaleLowerCase('pt-BR').includes(termo))
  return { itens:itens.slice((pagina-1)*limite,pagina*limite), total:itens.length, pagina,
    totalPaginas:Math.max(1,Math.ceil(itens.length/limite)) }
}

function detalheDaApi(pedido) {
  if (!Number.isSafeInteger(pedido?.id) || pedido.id < 1 || !Object.hasOwn(STATUS_PEDIDO,pedido.status)
    || !Number.isSafeInteger(pedido.total) || pedido.total < 0 || !Array.isArray(pedido.itens)
    || !Array.isArray(pedido.pagamentos) || !Array.isArray(pedido.historico)
    || !pedido.itens.every(i => Number.isSafeInteger(i?.produtoId) && typeof i.nomeProduto === 'string'
      && Number.isSafeInteger(i.quantidade) && i.quantidade > 0 && Number.isSafeInteger(i.subtotal))) {
    throw new ErroApi('O servidor enviou um pedido inválido.',{},502)
  }
  return mapearPedido(pedido)
}

export async function obterPedidoAdmin(id) { return detalheDaApi(await requisitarApi(`/vendas/${encodeURIComponent(id)}`)) }
export async function atualizarPedidoAdmin(id, { status, rastreio, observacao }) {
  return detalheDaApi(await requisitarApi(`/vendas/${encodeURIComponent(id)}/status`, {
    metodo:'POST', corpo:{ status, observacao, ...(rastreio?.trim() ? { codigoRastreio:rastreio.trim() } : {}) },
  }))
}
export const concluirEstorno = (id,motivo) => requisitarApi(`/pagamentos/${encodeURIComponent(id)}/concluir-estorno`, { metodo:'POST',corpo:{motivo} })
export const simularPix = id => requisitarApi(`/pagamentos/${encodeURIComponent(id)}/simular`, { metodo:'POST' })
