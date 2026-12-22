import { randomUUID } from 'node:crypto'
import { test, expect } from './sistema.mjs'

for (const largura of [390, 1440]) {
  test(`estoque ${largura}px: quantidade no cadastro e ajustes posteriores`, async ({ page, sistema }) => {
    test.setTimeout(60000)
    await page.setViewportSize({ width: largura, height: 900 })
    const { gerarHash } = await import('../../../backend/dist/modulos/clientes/senha.js')
    const email = `${randomUUID()}@estoque.fixture.example`, senha = 'Senha-Ficticia-123!'
    await sistema.cliente.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Admin fixture',$1,$2,'admin')", [email, await gerarHash(senha)])
    const { id: categoria } = (await sistema.cliente.query("SELECT id FROM categorias WHERE slug='testes'")).rows[0]
    await page.goto('/entrar')
    await page.locator('#login-email').fill(email)
    await page.locator('#login-senha').fill(senha)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/admin$/)
    await page.goto('/admin/produtos/novo')
    const nome = `Teste com estoque ${largura}`
    await page.locator('#item-categoria').selectOption(String(categoria))
    await page.locator('#item-nome').fill(nome)
    await page.locator('#item-preco').fill('19,90')
    await expect(page.locator('#item-estoque-inicial')).toHaveValue('0')
    await page.locator('#item-estoque-inicial').fill('17')
    const criada = page.waitForResponse(r => r.url().endsWith('/api/produtos') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Cadastrar item', exact: true }).click()
    const resposta = await criada
    expect(resposta.status()).toBe(201)
    const produto = await resposta.json()
    expect(produto.emEstoque).toBe(true)
    await expect(page).toHaveURL(/\/admin\/produtos$/)
    await page.goto(`/admin/produtos/${produto.id}/editar`)
    await expect(page.locator('#item-nome')).toHaveValue(nome)
    await expect(page.locator('#item-estoque-inicial')).toHaveCount(0)
    await page.getByRole('link', { name: 'Estoque deste produto', exact: true }).click()
    await expect(page.getByLabel('Buscar produto')).toHaveValue(nome)
    const linha = page.getByRole('row').filter({ hasText: nome })
    await expect(linha.getByRole('cell', { name: '17', exact: true })).toBeVisible()
    await linha.getByRole('button', { name: `Dar entrada no estoque: ${nome}`, exact: true }).click()
    await page.locator('#entrada-quantidade').fill('3')
    await page.locator('#entrada-motivo').fill('Reposição posterior ao cadastro')
    await page.getByRole('button', { name: 'Registrar entrada', exact: true }).click()
    await page.getByRole('button', { name: 'Concluir', exact: true }).click()
    await expect(linha.getByRole('cell', { name: '20', exact: true })).toBeVisible()
    await linha.getByRole('button', { name: 'Saídas e ajustes', exact: true }).click()
    const dialogo = page.getByRole('dialog', { name: `Estoque: ${nome}`, exact: true })
    await dialogo.getByLabel('Tipo de movimentação').selectOption('ajuste_negativo')
    await dialogo.getByLabel('Quantidade', { exact: true }).fill('2')
    await dialogo.getByLabel('Motivo', { exact: true }).fill('Correção da contagem física')
    await dialogo.getByRole('button', { name: 'Registrar movimentação', exact: true }).click()
    await expect(dialogo).toContainText('Movimentação registrada. Saldo atual: 18.')
    await page.goto(`/admin/produtos/${produto.id}/editar`)
    await page.locator('#item-nome').fill(`${nome} revisado`)
    await page.getByRole('button', { name: 'Salvar alterações', exact: true }).click()
    await expect(page).toHaveURL(/\/admin\/produtos$/)
    const saldo = (await sistema.cliente.query('SELECT estoque FROM produtos WHERE id=$1', [produto.id])).rows[0]
    expect(saldo.estoque).toBe(18)
    const historico = (await sistema.cliente.query('SELECT count(*)::int AS quantidade, sum(delta)::int AS saldo FROM movimentacoes_estoque WHERE produto_id=$1', [produto.id])).rows[0]
    expect(historico).toEqual({ quantidade: 3, saldo: 18 })
  })
}
