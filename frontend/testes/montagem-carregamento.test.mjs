import assert from 'node:assert/strict'
import { test } from 'node:test'
import { criarCatalogo } from '../src/services/catalogo.js'
import { criarCarregadorMontagem } from '../src/services/montagem.js'
import { consultarMock } from '../src/mocks/catalogo-api.js'

const categorias = ['aquarios', 'filtros', 'termostatos', 'iluminacao', 'substratos', 'decoracoes', 'plantas']

test('montador carrega fichas com nove consultas, sem consultar detalhes por produto', async () => {
  const consultas = []
  const api = criarCatalogo((caminho, parametros) => {
    consultas.push({ caminho, parametros })
    return consultarMock(caminho, parametros)
  })
  const resultado = await criarCarregadorMontagem(api)()
  assert.equal(consultas.length, 9)
  assert.equal(consultas.filter((c) => c.caminho === '/categorias').length, 1)
  assert.equal(consultas.filter((c) => c.caminho === '/peixes').length, 1)
  const listas = consultas.filter((c) => c.caminho === '/produtos')
  assert.deepEqual(listas.map((c) => c.parametros.categoria), categorias)
  assert.ok(listas.every((c) => c.parametros.incluir_ficha === 'true' && c.parametros.limite === 100))
  for (const categoria of categorias) {
    assert.ok(resultado[categoria].length > 0)
    for (const item of resultado[categoria]) assert.deepEqual(item, await api.obterProduto(item.id))
  }
  assert.ok(resultado.peixes.every((p) => p.fichaTecnica.tipo === 'peixes'))
})

test('montador preserva itens sem ficha, esgotados, preços e grupos vazios', async () => {
  const produto = { id: 1, nome: 'Legado sem ficha', categoria: 'aquarios', categoriaId: 1, preco: 12345, emEstoque: false, ficha: null }
  const api = criarCatalogo(async (caminho, parametros) => caminho === '/categorias'
    ? { itens: [{ id: 1, nome: 'Aquários', slug: 'aquarios' }, ...categorias.slice(1).map((slug, i) => ({ id: i + 2, nome: slug, slug }))], total: 7 }
    : { itens: caminho === '/produtos' && parametros.categoria === 'aquarios' ? [produto] : [], total: caminho === '/produtos' && parametros.categoria === 'aquarios' ? 1 : 0 })
  const resultado = await criarCarregadorMontagem(api)()
  assert.equal(resultado.aquarios[0].fichaTecnica, null)
  assert.equal(resultado.aquarios[0].preco, 12345)
  assert.equal(resultado.aquarios[0].emEstoque, false)
  assert.deepEqual(resultado.peixes, [])
  assert.ok(categorias.slice(1).every((c) => resultado[c].length === 0))
})

test('falha no lote é comunicada para permitir nova tentativa, sem requisições por item', async () => {
  let falhar = true
  const api = {
    listarCategorias: async () => [],
    listarPeixes: async () => ({ itens: [] }),
    listarProdutos: async () => { if (falhar) throw new Error('indisponível'); return { itens: [] } },
  }
  const carregar = criarCarregadorMontagem(api)
  await assert.rejects(carregar(), /indisponível/)
  falhar = false
  assert.deepEqual(await carregar(), Object.fromEntries(['peixes', ...categorias].map((c) => [c, []])))
})

test('opção de ficha exige booleano e não altera a listagem comum', async () => {
  const chamadas = []
  const api = criarCatalogo(async (caminho, parametros) => {
    chamadas.push({ caminho, parametros })
    return { itens: [], total: 0 }
  })
  await api.listarProdutos()
  assert.equal(chamadas.at(-1).parametros.incluir_ficha, undefined)
  await api.listarProdutos({ incluirFicha: false })
  assert.equal(chamadas.at(-1).parametros.incluir_ficha, 'false')
  await assert.rejects(api.listarProdutos({ incluirFicha: 'true' }), /Opção de ficha inválida/)
})
