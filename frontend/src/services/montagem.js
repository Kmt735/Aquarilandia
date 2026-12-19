import { listarCategorias, listarPeixes, listarProdutos } from './catalogo.js'

const CATEGORIAS = ['aquarios', 'filtros', 'termostatos', 'iluminacao', 'substratos', 'decoracoes', 'plantas']

// As fichas vêm na própria página de produtos; não há consulta de detalhe por item.
// Preserva a seleção de até 100 itens por grupo utilizada pelo montador.
export function criarCarregadorMontagem(catalogo = { listarCategorias, listarPeixes, listarProdutos }) {
  return async () => {
    const categorias = await catalogo.listarCategorias()
    const [peixes, ...grupos] = await Promise.all([
      catalogo.listarPeixes({ limite: 100 }).then((r) => r.itens),
      ...CATEGORIAS.map((categoria) => catalogo.listarProdutos(
        { categoria, limite: 100, incluirFicha: true }, { categorias },
      ).then((r) => r.itens)),
    ])
    return { peixes, ...Object.fromEntries(CATEGORIAS.map((chave, i) => [chave, grupos[i]])) }
  }
}

export const carregarCatalogoMontagem = criarCarregadorMontagem()
