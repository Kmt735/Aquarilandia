import assert from 'node:assert/strict'
import { test } from 'node:test'
import { criarBusca } from '../src/utils/busca.js'
import { criarCatalogo } from '../src/services/catalogo.js'

const categorias = [{ id: 2, nome: 'Aquários', slug: 'aquarios' }]
const produto = { id: 1, nome: 'Aquário', preco: 12345, categoria: 'Aquários' }
const base = () => ({
  listarCategorias: async () => categorias,
  listarProdutos: async () => ({ itens: [produto] }),
  listarPeixes: async () => ({ itens: [] }),
})

test('busca vazia mostra páginas úteis sem consultar o catálogo', async () => {
  const inesperada = async () => assert.fail('Não deve consultar a API')
  const pesquisar = criarBusca({ listarCategorias: inesperada, listarProdutos: inesperada, listarPeixes: inesperada })
  const r = await pesquisar('   ')
  assert.equal(r.length, 4)
  assert.ok(r.every(p => p.tipo === 'Página'))
})

test('reutiliza categorias, preserva centavos, preferência de peixe e sinal de cancelamento', async () => {
  let leituras = 0
  const chamadas = []
  const controle = new AbortController()
  const peixe = { ...produto, tipo: 'peixe', ficha: {}, cientifico: 'Species fixture' }
  const pesquisar = criarBusca({
    listarCategorias: async ({ signal }) => { assert.equal(signal, controle.signal); leituras++; return categorias },
    listarProdutos: async (f, o) => { chamadas.push([f, o]); return { itens: [produto] } },
    listarPeixes: async (f, o) => { chamadas.push([f, o]); return { itens: [peixe] } },
  })
  const r = await pesquisar('  aquário  ', { signal: controle.signal })
  assert.equal(r.filter(p => p.to === '/peixes/1').length, 1)
  assert.equal(r.some(p => p.to === '/loja/1'), false)
  assert.match(r[0].sub, /123,45/)
  assert.equal(r[0].tipo, 'Peixe')
  assert.ok(r.some(p => p.tipo === 'Categoria'))
  assert.deepEqual(chamadas[0][0], { busca: 'aquário', limite: 8 })
  assert.equal(chamadas[0][1].categorias, categorias)
  assert.ok(chamadas.every(([, o]) => o.signal === controle.signal))
  await pesquisar('outra consulta', { signal: controle.signal })
  assert.equal(leituras, 1)
  assert.equal(chamadas.length, 4) // Produtos e peixes são sempre atualizados.
})

test('categorias expiram em um minuto e nova instância não compartilha cache', async () => {
  let agora = 0, leituras = 0
  const api = { ...base(), listarCategorias: async () => { leituras++; return categorias } }
  const pesquisar = criarBusca(api, () => agora)
  await pesquisar('um')
  agora = 59_999
  await pesquisar('dois')
  assert.equal(leituras, 1)
  agora = 60_000
  await pesquisar('três')
  assert.equal(leituras, 2)
  await criarBusca(api, () => agora)('quatro')
  assert.equal(leituras, 3)
})

test('falha de categorias permite tentar novamente sem guardar o erro', async () => {
  let tentativas = 0
  const pesquisar = criarBusca({ ...base(), listarCategorias: async () => {
    if (++tentativas === 1) throw new Error('Indisponível')
    return categorias
  } })
  await assert.rejects(pesquisar('aquário'), /Indisponível/)
  assert.ok((await pesquisar('aquário')).some(p => p.to === '/loja/1'))
  assert.equal(tentativas, 2)
})

test('resposta de categorias cancelada não abastece cache nem dispara produtos', async () => {
  let responder, leituras = 0, produtos = 0
  const pesquisar = criarBusca({ ...base(),
    listarCategorias: async () => ++leituras === 1 ? new Promise(r => { responder = r }) : categorias,
    listarProdutos: async () => { produtos++; return { itens: [produto] } },
  })
  const controle = new AbortController()
  const primeira = pesquisar('antiga', { signal: controle.signal })
  controle.abort()
  responder(categorias)
  await assert.rejects(primeira, { name: 'AbortError' })
  assert.equal(produtos, 0)
  await pesquisar('atual')
  assert.equal(leituras, 2)
  assert.equal(produtos, 1)
})

test('resposta tardia de produtos não conclui uma busca já cancelada', async () => {
  let responder
  const controle = new AbortController()
  const pesquisar = criarBusca({ ...base(), listarProdutos: async () => new Promise(r => { responder = r }) })
  const pendente = pesquisar('antiga', { signal: controle.signal })
  await Promise.resolve()
  controle.abort()
  responder({ itens: [produto] })
  await assert.rejects(pendente, { name: 'AbortError' })
})

test('busca com catálogo real reaproveita metadados e passa signal a todas as páginas', async () => {
  const chamadas = [], controle = new AbortController()
  const api = criarCatalogo(async (rota, params, { signal }) => {
    assert.equal(signal, controle.signal)
    chamadas.push(rota)
    if (rota === '/categorias') return { itens: categorias, total: 1 }
    if (rota === '/peixes') return { itens: [], total: 0 }
    return { itens: [{ ...produto, categoriaId: 2, categoria: 'aquarios', emEstoque: true }], total: 1 }
  })
  const pesquisar = criarBusca(api)
  await pesquisar('aquário', { signal: controle.signal })
  assert.deepEqual(chamadas.sort(), ['/categorias', '/peixes', '/produtos'])
  chamadas.length = 0
  await pesquisar('filtro', { signal: controle.signal })
  assert.deepEqual(chamadas.sort(), ['/peixes', '/produtos'])
})

test('paginação interrompida não inicia a página seguinte', async () => {
  let chamadas = 0
  const controle = new AbortController()
  const api = criarCatalogo(async () => {
    chamadas++
    controle.abort()
    return { itens: categorias, total: 2 }
  })
  await assert.rejects(api.listarCategorias({ signal: controle.signal }), { name: 'AbortError' })
  assert.equal(chamadas, 1)
})
