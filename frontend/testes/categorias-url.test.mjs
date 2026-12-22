import assert from 'node:assert/strict'
import { test } from 'node:test'
import { categoriaNaApi, categoriaNaUrl } from '../src/utils/categorias.js'
import { urlCategoria, urlLoja } from '../src/utils/rotas.js'
import { criarCatalogo } from '../src/services/catalogo.js'

test('links comerciais de Tratamento usam a nova URL, incluindo rótulos e slugs antigos', () => {
  for (const categoria of ['condicionadores', 'tratamento', 'Tratamento', 'Condicionadores', 'Condicionadores e medicamentos']) {
    assert.equal(categoriaNaUrl(categoria), 'tratamento')
    assert.equal(categoriaNaApi(categoria), 'condicionadores')
    assert.equal(urlLoja({ categoria }), '/loja?categoria=tratamento')
    assert.equal(urlCategoria(categoria), '/loja?categoria=tratamento')
  }
  assert.equal(urlCategoria({ id: 8, nome: 'Tratamento', slug: 'condicionadores' }), '/loja?categoria=tratamento')
})

test('a nova URL consulta a mesma categoria e mantém a ficha técnica e filtros', async () => {
  const parametrosRecebidos = []
  const api = criarCatalogo(async (rota, parametros) => {
    if (rota === '/categorias') return { itens: [{ id: 8, nome: 'Tratamento', slug: 'condicionadores' }], total: 1 }
    parametrosRecebidos.push(parametros)
    return { itens: [{ id: 16, categoriaId: 8, categoria: 'condicionadores', nome: 'Acidificante', preco: 2990, emEstoque: true, ficha: { tipo: 'condicionadores', dados: { tipo: 'acidificante', tipoAgua: 'doce' } } }], total: 1 }
  })
  for (const categoria of ['tratamento', 'condicionadores']) {
    const r = await api.listarProdutos({ categoria, agua: 'doce', min: '10,00', busca: 'Acidificante' })
    assert.equal(r.itens[0].categoria, 'Tratamento')
    assert.equal(r.itens[0].fichaTecnica.dados.tipo, 'acidificante')
  }
  assert.deepEqual(parametrosRecebidos[0], parametrosRecebidos[1])
  assert.equal(parametrosRecebidos[0].categoria, 'condicionadores')
  assert.equal(parametrosRecebidos[0].tipo_agua, 'doce')
  assert.equal(parametrosRecebidos[0].preco_min, 1000)
})

test('Testes, Peixes e categorias personalizadas mantêm seus endereços', () => {
  for (const valor of ['testes', 'aquarios', 'tratamento-especial', '', undefined]) {
    assert.equal(categoriaNaUrl(valor), valor)
    assert.equal(categoriaNaApi(valor), valor)
  }
  assert.equal(urlCategoria('testes'), '/loja?categoria=testes')
  assert.equal(urlCategoria('peixes'), '/peixes')
})
