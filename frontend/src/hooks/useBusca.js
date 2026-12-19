import { useCallback, useEffect, useState } from 'react'
import { criarBusca } from '../utils/busca'

// A pausa reduz consultas; o abort cancela a anterior e impede resultados fora de ordem.
// Separado de useConsulta para não mudar o ciclo de vida das demais telas.
export default function useBusca(consulta) {
  const [pesquisar] = useState(() => criarBusca())
  const [versao, setVersao] = useState(0)
  const termo = consulta.trim()
  const chave = JSON.stringify([termo, versao])
  const [resposta, setResposta] = useState({ chave: null, dados: null, erro: null })

  useEffect(() => {
    const controle = new AbortController()
    const timer = setTimeout(() => {
      pesquisar(termo, { signal: controle.signal })
        .then((dados) => {
          if (!controle.signal.aborted) setResposta({ chave, dados, erro: null })
        })
        .catch((erro) => {
          if (!controle.signal.aborted) setResposta({ chave, dados: null, erro })
        })
    }, termo ? 300 : 0)
    return () => {
      clearTimeout(timer)
      controle.abort()
    }
  }, [chave, pesquisar, termo])

  const recarregar = useCallback(() => setVersao((v) => v + 1), [])
  const carregando = resposta.chave !== chave
  return { dados: resposta.dados, erro: carregando ? null : resposta.erro, carregando, recarregar }
}
