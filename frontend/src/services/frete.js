import { cepValido } from '../utils/cep.js'
import { MENSAGENS } from '../utils/validacao.js'
import { ErroApi } from './http.js'
import { requisitarApi } from './api.js'
import { itensDaCompra } from './pedidos.js'

export const AVISO_PEIXE =
  'Peixes vivos são entregues só em São João del Rei. Fora daqui, você pode retirar na loja.'

export const cotarCompra = (linhas, entrega) => requisitarApi('/frete/calcular', {
  metodo: 'POST', corpo: { itens: itensDaCompra(linhas), ...(entrega.tipo === 'retirada' ? { retirada: true } : { cep: entrega.cep, ...(entrega.bairro ? {bairro:entrega.bairro} : {}), ...(entrega.servicoFreteId ? {servicoFreteId:entrega.servicoFreteId} : {}) }) },
})
export async function calcularFrete(cep, linhas, bairro) {
  if (!cepValido(cep)) throw new ErroApi('CEP inválido.', { cep: MENSAGENS.cep })
  try {
    const cotacao = await cotarCompra(linhas, { cep, bairro })
    return { cotacao, opcoes: (cotacao.opcoesFrete ?? [cotacao]).map((o) => ({ id:'endereco', servicoFreteId:o.servicoFrete?.id, nome:o.servicoFrete ? `${o.servicoFrete.transportadora} · ${o.servicoFrete.nome}` : 'Entrega', valor:o.frete/100, prazo:o.servicoFrete?.id === 'entrega-local' ? 'até 2 dias úteis, de segunda a sexta' : o.servicoFrete?.id?.startsWith('melhorenvio-') ? `até ${o.prazoDias} dia(s) úteis, incluindo preparação` : `${o.prazoDias} dia(s)`, disponivel:true })) }
  } catch (erro) {
    return { opcoes: [{ id: 'endereco', disponivel: false, motivo: erro.erro ?? 'Não foi possível calcular a entrega. Tente novamente.' }] }
  }
}
