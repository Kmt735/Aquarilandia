import { requisitarApi } from './api.js'
import { ErroApi } from './http.js'
import { servicos } from '../data/servicos.js'

export async function enviarOrcamento(dados) {
  const servico = servicos.find((item) => item.id === dados.servico || item.nome === dados.servico)
  const resposta = await requisitarApi('/orcamentos', {
    metodo: 'POST', corpo: { ...dados, servico: servico?.id ?? dados.servico },
  })
  if (!Number.isSafeInteger(resposta?.id) || resposta.id < 1 || resposta.status !== 'novo'
    || resposta.servico !== (servico?.nome ?? dados.servico)) {
    throw new ErroApi('O servidor não confirmou a solicitação. Tente novamente.', {}, 502)
  }
  return resposta
}
