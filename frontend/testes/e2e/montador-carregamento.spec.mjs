import { test, expect } from './sistema.mjs'

function conferirConsultas(consultas) {
  const categorias = ['aquarios', 'filtros', 'termostatos', 'iluminacao', 'substratos', 'decoracoes', 'plantas']
  expect([...new Set(consultas.map(u => u.searchParams.get('categoria')))].sort()).toEqual([...categorias].sort())
  expect(consultas.every(u => u.searchParams.get('incluir_ficha') === 'true' && u.searchParams.get('limite') === '100')).toBe(true)
  // O StrictMode do Vite pode iniciar o efeito duas vezes; o teste unitário mede uma execução exata.
  for (const categoria of categorias) {
    const quantidade = consultas.filter(u => u.searchParams.get('categoria') === categoria).length
    expect(quantidade).toBeGreaterThanOrEqual(1)
    expect(quantidade).toBeLessThanOrEqual(2)
  }
}

for (const largura of [320, 1440]) {
  test(`montador ${largura}px: fichas em lote preservam total, avisos e montagem salva`, async ({ page, sistema }) => {
    await page.setViewportSize({ width: largura, height: 850 })
    const { rows: [filtro] } = await sistema.cliente.query(`
      INSERT INTO produtos(categoria_id,nome,preco,estoque)
      SELECT id,'Filtro pequeno de teste',5000,3 FROM categorias WHERE slug='filtros' RETURNING id`)
    try {
      await sistema.cliente.query("INSERT INTO filtros(produto_id,tipo,vazao_lh,aquario_max_litros) VALUES ($1,'interno',100,30)", [filtro.id])
      const escolhas = { aquario: [{ id: sistema.ids.aquario, qtd: 1 }], equipamentos: [{ id: filtro.id, qtd: 1 }], substrato: [], decoracao: [], plantas: [], peixes: [] }
      await page.addInitScript(montagem => {
        if (!localStorage.getItem('aquarilandia-monte-aquario-v1')) localStorage.setItem('aquarilandia-monte-aquario-v1', JSON.stringify(montagem))
      }, { versao: 1, etapa: 1, concluidas: ['aquario'], aquarioProprio: null, escolhas })
      const consultas = [], detalhes = []
      page.on('request', req => {
        const url = new URL(req.url())
        if (url.pathname === '/api/produtos') consultas.push(url)
        if (/^\/api\/produtos\/\d+$/.test(url.pathname)) detalhes.push(url.pathname)
      })
      await page.goto('/meu-primeiro-aquario/montar')
      await expect(page.getByRole('heading', { level: 2, name: 'Equipamentos', exact: true })).toBeVisible()
      await page.waitForLoadState('networkidle')
      conferirConsultas(consultas.splice(0))
      expect(detalhes).toEqual([])
      if (largura < 900) await page.getByRole('button', { name: /^Ver lista/ }).click()
      const resumo = largura < 900 ? page.getByRole('dialog', { name: 'Lista da montagem' }) : page.getByRole('complementary', { name: 'Resumo da montagem' })
      await expect(resumo.getByText('R$ 173,45', { exact: true })).toBeVisible()
      await expect(resumo.getByText('Filtro pequeno de teste é pequeno para o aquário', { exact: true })).toBeVisible()
      await expect(resumo.getByText(/Esse filtro atende aquários de até 30 L, e o seu tem 60 L/)).toBeVisible()
      await expect(resumo.getByRole('button', { name: 'Adicionar ao carrinho', exact: true })).toBeEnabled()
      await page.reload()
      await expect(page.getByRole('heading', { level: 2, name: 'Equipamentos', exact: true })).toBeVisible()
      await page.waitForLoadState('networkidle')
      conferirConsultas(consultas)
      expect(detalhes).toEqual([])
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('aquarilandia-monte-aquario-v1')).escolhas)).toEqual(escolhas)
    } finally {
      await sistema.cliente.query('DELETE FROM filtros WHERE produto_id=$1', [filtro.id])
      await sistema.cliente.query('DELETE FROM produtos WHERE id=$1', [filtro.id])
    }
  })
}
