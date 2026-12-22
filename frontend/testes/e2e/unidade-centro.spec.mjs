import { test, expect } from './sistema.mjs'

for (const largura of [390, 1440]) {
  test(`unidade Centro ${largura}px: rodapé, WhatsApp e políticas`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 })
    await page.goto('/')
    const rodape = page.getByRole('contentinfo')
    await expect(rodape).toContainText('Rua Antônio Rocha, 27')
    await expect(rodape).toContainText('WhatsApp (32) 99956-2359')
    await expect(rodape).not.toContainText('Matosinhos')
    if (largura < 640) await rodape.locator('summary').filter({ hasText: 'Loja física' }).click()
    await expect(rodape.getByRole('link', { name: 'Ver no mapa', exact: false })).toHaveCount(1)
    const contatos = page.locator('a[href*="wa.me/"]')
    expect(await contatos.count()).toBeGreaterThan(0)
    for (const contato of await contatos.all()) expect(new URL(await contato.getAttribute('href')).pathname).toBe('/5532999562359')
    for (const nome of ['Política de entrega', 'Política de frete']) {
      const grupo = rodape.locator('details').filter({ has: page.locator('summary').filter({ hasText: 'Ajuda' }) })
      if (largura < 640 && await grupo.getAttribute('open') === null) await grupo.locator('summary').click()
      await rodape.getByRole('link', { name: nome, exact: true }).click()
      await expect(page.getByRole('main')).toContainText('unidade Centro')
      await expect(page.getByRole('main')).not.toContainText('Matosinhos')
    }
  })
}
