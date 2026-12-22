import { randomUUID } from 'node:crypto'
import { test, expect } from './sistema.mjs'

for (const largura of [390, 1440]) {
  test(`categorias ${largura}px: cadastrar Testes e Tratamento e filtrar a vitrine`, async ({ page, sistema }) => {
    test.setTimeout(60000)
    await page.setViewportSize({ width: largura, height: 900 })
    const { gerarHash } = await import('../../../backend/dist/modulos/clientes/senha.js')
    const email = `${randomUUID()}@categorias.fixture.example`, senha = 'Senha-Ficticia-123!'
    await sistema.cliente.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Admin fixture',$1,$2,'admin')", [email, await gerarHash(senha)])
    const categorias = (await sistema.cliente.query('SELECT id,nome,slug FROM categorias')).rows
    const testes = categorias.find(c => c.slug === 'testes'), tratamento = categorias.find(c => c.slug === 'condicionadores')
    await page.goto('/entrar')
    await page.locator('#login-email').fill(email)
    await page.locator('#login-senha').fill(senha)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/admin$/)
    const produtos = []
    for (const [categoria, nome, tipo] of [[testes, `Teste de pH da loja ${largura}`, null], [tratamento, `Acidificante da loja ${largura}`, 'acidificante']]) {
      await page.goto('/admin/produtos/novo')
      await expect(page.locator('#item-categoria').getByRole('option', { name: 'Testes', exact: true })).toHaveCount(1)
      await expect(page.locator('#item-categoria').getByRole('option', { name: 'Tratamento', exact: true })).toHaveCount(1)
      await expect(page.locator('#item-categoria').getByRole('option', { name: 'Condicionadores e medicamentos', exact: true })).toHaveCount(0)
      await page.locator('#item-categoria').selectOption(String(categoria.id))
      await page.locator('#item-nome').fill(nome)
      await page.locator('#item-preco').fill('45,90')
      if (tipo) {
        await page.getByLabel('Tipo de tratamento', { exact: false }).selectOption(tipo)
        await page.getByLabel('Tipo de água', { exact: false }).selectOption('doce')
        await expect(page.getByRole('option', { name: 'Alcalinizante', exact: true })).toHaveCount(1)
        await expect(page.getByRole('option', { name: 'Teste de água', exact: true })).toHaveCount(0)
      } else {
        await expect(page.getByLabel('Tipo de tratamento', { exact: false })).toHaveCount(0)
      }
      const resposta = page.waitForResponse(r => r.url().endsWith('/api/produtos') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Cadastrar item', exact: true }).click()
      const r = await resposta; expect(r.status()).toBe(201)
      const p = await r.json(); produtos.push({ ...p, categoria: categoria.slug })
      expect(p.categoriaId).toBe(categoria.id)
      expect(p.ficha?.dados?.tipo ?? null).toBe(tipo)
      await expect(page).toHaveURL(/\/admin\/produtos$/)
    }
    for (const p of produtos) {
      await page.goto(`/loja?categoria=${p.categoria}`)
      if (p.categoria === 'condicionadores') await expect(page).toHaveURL(/categoria=tratamento/)
      await expect(page.getByRole('heading', { name: p.nome, exact: true })).toBeVisible()
      const outro = produtos.find(x => x.id !== p.id)
      await expect(page.getByRole('heading', { name: outro.nome, exact: true })).toHaveCount(0)
    }
    await page.goto('/')
    if (largura < 900) await page.getByRole('button', { name: 'Ver todas as categorias', exact: true }).click()
    await expect(page.locator('#lista-categorias').getByRole('link', { name: /Testes/ })).toBeVisible()
    await expect(page.locator('#lista-categorias').getByRole('link', { name: /Tratamento/ })).toHaveAttribute('href', '/loja?categoria=tratamento')
    await expect(page.locator('a[href*="categoria=condicionadores"]')).toHaveCount(0)

    // Menu de celular e menu de desktop devem abrir o mesmo endereço comercial.
    if (largura < 900) {
      await page.getByRole('button', { name: 'Abrir menu', exact: true }).click()
      const menu = page.getByRole('dialog', { name: 'Menu', exact: true })
      await menu.getByRole('button', { name: 'Loja', exact: true }).click()
      await menu.getByRole('link', { name: 'Tratamento', exact: true }).click()
    } else {
      await page.getByRole('button', { name: 'Loja', exact: true }).click()
      await page.getByRole('menuitem', { name: /^Tratamento/ }).click()
    }
    await expect(page).toHaveURL(/categoria=tratamento/)
    await page.getByRole('button', { name: 'Buscar (atalho: tecla /)', exact: true }).click()
    await page.getByRole('combobox', { name: 'Buscar produtos, peixes ou categorias' }).fill('Tratamento')
    await page.getByRole('option', { name: /Tratamento/ }).click()
    await expect(page).toHaveURL(/categoria=tratamento/)

    const acidificante = produtos.find(p => p.categoria === 'condicionadores')
    await sistema.cliente.query('UPDATE produtos SET estoque=5 WHERE id=$1', [acidificante.id])
    await page.goto(`/loja/${acidificante.id}`)
    await expect(page.getByRole('link', { name: 'Tratamento', exact: true })).toHaveAttribute('href', '/loja?categoria=tratamento')
    await page.getByRole('button', { name: 'Adicionar ao carrinho', exact: true }).click()
    await page.getByRole('button', { name: /^(Abrir carrinho|Carrinho,)/ }).click()
    const carrinho = page.getByRole('dialog', { name: /Seu carrinho/ })
    await expect(carrinho).toContainText(acidificante.nome)
    await expect(carrinho).toContainText('R$ 45,90')
  })
}


test('link antigo de Tratamento preserva filtros e paginação e funciona com voltar/avançar', async ({ page }) => {
  await page.goto('/entrar')
  await page.goto('/loja?categoria=condicionadores&agua=doce&min=10&max=200&ordem=preco&pagina=2')
  await expect(page).toHaveURL(/categoria=tratamento/)
  const parametros = new URL(page.url()).searchParams
  for (const [chave, valor] of Object.entries({ agua: 'doce', min: '10', max: '200', ordem: 'preco', pagina: '2' })) expect(parametros.get(chave)).toBe(valor)
  await expect(page.getByRole('heading', { name: 'Tratamento', exact: true, level: 1 })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/entrar$/)
  await page.goForward()
  await expect(page).toHaveURL(/categoria=tratamento/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tratamento', exact: true, level: 1 })).toBeVisible()
})
