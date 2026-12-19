import { test, expect } from './sistema.mjs'

async function abrirBusca(page) {
  await page.getByRole('button', { name: 'Buscar (atalho: tecla /)', exact: true }).click()
  return page.getByRole('combobox', { name: 'Buscar produtos, peixes ou categorias' })
}

for (const largura of [320, 1440]) {
  test(`busca ${largura}px: pausa na digitação, categorias reutilizadas e navegação por teclado`, async ({ page, sistema }) => {
    await page.setViewportSize({ width: largura, height: 800 })
    await page.goto('/entrar')
    await page.waitForLoadState('networkidle')
    const buscas = []
    let categorias = 0
    page.on('request', req => {
      const url = new URL(req.url())
      if (url.pathname === '/api/categorias') categorias++
      if (['/api/produtos', '/api/peixes'].includes(url.pathname) && url.searchParams.has('busca')) buscas.push(url.searchParams.get('busca'))
    })
    const campo = await abrirBusca(page)
    await expect(page.getByRole('option')).toHaveCount(4)
    await campo.pressSequentially('Aquário', { delay: 25 })
    expect(buscas).toEqual([])
    await expect(page.getByRole('option')).toHaveCount(8)
    expect(buscas).toEqual(['Aquário', 'Aquário'])
    expect(categorias).toBe(1)

    await campo.fill('Peixe API Pacífico')
    await expect(page.getByRole('option')).toHaveCount(1)
    await expect(page.getByRole('option')).toContainText('Peixe API Pacífico')
    expect(buscas).toEqual(['Aquário', 'Aquário', 'Peixe API Pacífico', 'Peixe API Pacífico'])
    expect(categorias).toBe(1)
    await campo.press('ArrowDown')
    await campo.press('Enter')
    await expect(page).toHaveURL(new RegExp(`/peixes/${sistema.ids.peixe}$`))
  })
}

test('busca cancela pedidos antigos, ignora respostas atrasadas e aborta ao fechar', async ({ page, sistema }) => {
  await page.goto('/entrar')
  await page.waitForLoadState('networkidle')
  const pendentes = [], canceladas = []
  page.on('requestfailed', req => {
    if (['antiga', 'pendente'].includes(new URL(req.url()).searchParams.get('busca'))) canceladas.push(req.url())
  })
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    if (!['antiga', 'pendente'].includes(url.searchParams.get('busca'))) return route.continue()
    await new Promise(resolve => pendentes.push(resolve))
    const itens = url.pathname === '/api/peixes' ? [] : [{ id: sistema.ids.aquario, nome: 'Resultado antigo', preco: 1000, categoriaId: 2, categoria: 'aquarios', emEstoque: true }]
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ itens, total: itens.length }) }).catch(() => {})
  })
  const campo = await abrirBusca(page)
  await campo.fill('antiga')
  await expect.poll(() => pendentes.length).toBe(2)
  await campo.fill('Aquário')
  pendentes.splice(0).forEach(resolver => resolver())
  await expect(page.getByRole('option')).toHaveCount(8)
  await expect(page.getByRole('option', { name: /Resultado antigo/ })).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => canceladas.length).toBe(2)

  await campo.fill('pendente')
  await expect.poll(() => pendentes.length).toBe(2)
  await page.getByRole('dialog', { name: 'Buscar no site' }).getByRole('button', { name: 'Fechar', exact: true }).click()
  pendentes.splice(0).forEach(resolver => resolver())
  await expect.poll(() => canceladas.length).toBe(4)
  await abrirBusca(page)
  await expect(page.getByRole('option')).toHaveCount(4)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('busca permite repetir consulta após falha de categorias e cancela timer ao limpar', async ({ page }) => {
  await page.goto('/entrar')
  await page.waitForLoadState('networkidle')
  let tentativas = 0
  const buscas = []
  await page.route('**/api/categorias?*', route => ++tentativas === 1 ? route.abort('failed') : route.continue())
  page.on('request', req => {
    const url = new URL(req.url())
    if (url.searchParams.has('busca')) buscas.push(url.searchParams.get('busca'))
  })
  const campo = await abrirBusca(page)
  await campo.fill('Aquário')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(buscas).toEqual([])
  await page.getByRole('button', { name: 'Tentar de novo', exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(8)
  expect(tentativas).toBe(2)
  expect(buscas).toEqual(['Aquário', 'Aquário'])
  await campo.fill('consulta descartada')
  await campo.fill('')
  await expect(page.getByRole('option')).toHaveCount(4)
  await page.waitForTimeout(400) // Tempo superior ao debounce: a consulta apagada não deve sair.
  expect(buscas).toEqual(['Aquário', 'Aquário'])
})
