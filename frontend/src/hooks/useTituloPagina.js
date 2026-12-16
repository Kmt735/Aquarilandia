import { useEffect } from 'react'

const TITULO_INICIO = 'Aquarilândia em São João del-Rei | Peixes e aquários'
const DESCRICAO_PADRAO = 'Aquarilândia em São João del-Rei, MG: peixes ornamentais, aquários, acessórios e serviços de aquarismo. Compre online e consulte entrega ou retirada na loja.'

// Título da aba por página (item 24 · encontrável) e anúncio da troca de página para leitores de tela.
// `descricao` (opcional) vira a meta description enquanto a página estiver aberta.
export default function useTituloPagina(titulo, descricao) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · Aquarilândia` : TITULO_INICIO
  }, [titulo])

  useEffect(() => {
    let meta = document.querySelector('meta[name="description"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'description'
      document.head.append(meta)
    }
    meta.content = descricao || DESCRICAO_PADRAO
    return () => { meta.content = DESCRICAO_PADRAO }
  }, [descricao])
}
