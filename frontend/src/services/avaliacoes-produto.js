// Avaliações de compras entregues: persistidas no servidor e publicadas após moderação.
import { requisitarApi } from './api.js'
import { ErroApi } from './http.js'
import { NOTAS } from '../data/avaliacao-site.js'

export const LIMITE_COMENTARIO_PRODUTO = 500
export const LIMITE_NOME = 40

// Peixe e produto podem ter o mesmo id numérico: a chave junta o tipo
export const chaveItem = (item) => `${item?.tipo === 'peixe' ? 'peixe' : 'produto'}:${item?.id}`

export function montarAvaliacaoProduto({ nota, nome, comentario }, agora = Date.now()) {
  if (!NOTAS.includes(nota)) throw new ErroApi('Escolha uma nota de 1 a 5.', { nota: 'Escolha uma nota de 1 a 5.' })
  return {
    id: `${agora.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    criadaEm: new Date(agora).toISOString(),
    nota,
    nome: String(nome ?? '').trim().replace(/\s+/g, ' ').slice(0, LIMITE_NOME) || null,
    comentario: String(comentario ?? '').trim().slice(0, LIMITE_COMENTARIO_PRODUTO) || null,
  }
}

const caminho = (item) => `/avaliacoes/produtos/${encodeURIComponent(item.id)}`
export const listarAvaliacoesProduto = (item) => requisitarApi(caminho(item))
export const obterMinhaAvaliacao = (item) => requisitarApi(`${caminho(item)}/minha`)
export async function enviarAvaliacaoProduto(item, dados) {
  const { nota, nome, comentario } = montarAvaliacaoProduto(dados)
  return requisitarApi(caminho(item), { metodo: 'POST', corpo: { nota, nome, comentario } })
}

export function resumirNotas(lista) {
  const total = lista.length
  return {
    total,
    media: total ? lista.reduce((s, a) => s + a.nota, 0) / total : 0,
    distribuicao: [...NOTAS].reverse().map((nota) => ({ nota, qtd: lista.filter((a) => a.nota === nota).length })),
  }
}
