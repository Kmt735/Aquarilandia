import { useCallback, useState } from 'react'
import useConsulta from './useConsulta'
import useAuth from './useAuth'
import { chaveItem, enviarAvaliacaoProduto, obterMinhaAvaliacao, listarAvaliacoesProduto, resumirNotas } from '../services/avaliacoes-produto'

export default function useAvaliacoesProduto(tipo, id) {
  const { usuario } = useAuth()
  const item = { tipo, id }
  const chave = chaveItem(item)
  const { dados, carregando, erro, recarregar } = useConsulta(() => listarAvaliacoesProduto(item), [chave])
  const minha = useConsulta(() => usuario ? obterMinhaAvaliacao(item) : Promise.resolve(null), [chave, usuario?.id])
  const recarregarMinha = minha.recarregar
  const [enviada, setEnviada] = useState(null)
  const identidade = `${chave}:${usuario?.id ?? ''}`
  const enviar = useCallback(async (campos) => {
    const avaliacao = await enviarAvaliacaoProduto({ tipo, id }, campos)
    setEnviada(`${chaveItem({tipo,id})}:${usuario?.id ?? ''}`)
    recarregarMinha()
    return avaliacao
  }, [tipo, id, usuario?.id, recarregarMinha])
  const lista = dados ?? []
  return { lista, resumo: resumirNotas(lista), carregando, erro, recarregar, enviar,
    jaAvaliou: enviada === identidade || Boolean(minha.dados) }
}
