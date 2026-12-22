import { randomUUID } from 'node:crypto'
import { test, expect } from './sistema.mjs'

for (const largura of [390, 1440]) {
  test(`login admin ${largura}px: erro não troca a senha, nova tentativa, recarga e nova entrada`, async ({ page, sistema }) => {
    await page.setViewportSize({ width: largura, height: 900 })
    const { gerarHash } = await import('../../../backend/dist/modulos/clientes/senha.js')
    const email = `${randomUUID()}@login.fixture.example`, senha = '  Senha-Fictícia-Ç-123!  '
    const hash = await gerarHash(senha)
    const { rows: [admin] } = await sistema.cliente.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Admin de teste',$1,$2,'admin') RETURNING id", [email, hash])
    await page.goto('/entrar')
    await page.locator('#login-email').fill(email.toUpperCase())
    await page.locator('#login-senha').fill(senha.trim())
    let resposta = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    expect((await resposta).status()).toBe(401)
    await expect(page.getByRole('alert')).toContainText('Email ou senha incorretos.')
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      if (tentativa) {
        await page.goto('/entrar')
        await page.locator('#login-email').fill(email)
      }
      await page.locator('#login-senha').fill(senha)
      await page.getByRole('button', { name: 'Mostrar senha', exact: true }).click()
      expect(await page.locator('#login-senha').inputValue() === senha).toBe(true)
      await page.getByRole('button', { name: 'Ocultar senha', exact: true }).click()
      resposta = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      expect((await resposta).status()).toBe(200)
      await expect(page).toHaveURL(/\/admin$/)
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Painel do administrador', exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Sair', exact: true }).click()
    }
    const atual = (await sistema.cliente.query('SELECT senha_hash FROM clientes WHERE id=$1', [admin.id])).rows[0].senha_hash
    expect(atual === hash, 'O hash deve permanecer igual após todas as entradas e saídas.').toBe(true)
  })
}
