import { test, expect } from './sistema.mjs'

for (const largura of [320, 390, 1440]) {
  test(`reposição ${largura}px: consulta identifica o produto sem prometer aviso ou coletar e-mail`, async ({ page, sistema }) => {
    await page.setViewportSize({ width: largura, height: 800 })
    const escritas = []
    page.on('request', req => {
      if (req.url().startsWith(sistema.origem) && !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) escritas.push(req.url())
    })
    for (const rota of ['/loja?disponibilidade=out', `/loja/${sistema.ids.semFicha}`]) {
      await page.goto(rota)
      const botao = rota.startsWith('/loja?')
        ? page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Acessório API sem ficha', exact: true }) }).getByRole('button', { name: 'Consultar reposição', exact: true })
        : page.getByRole('button', { name: 'Consultar reposição', exact: true })
      await botao.click()
      const modal = page.getByRole('dialog', { name: 'Consultar reposição', exact: true })
      await expect(modal).toBeVisible()
      await expect(modal.getByText(/Acessório API sem ficha está esgotado/)).toBeVisible()
      await expect(modal.locator('input')).toHaveCount(0)
      await expect(modal.getByText(/Vamos avisar|Deixe seu e-mail|Quero ser avisado/)).toHaveCount(0)
      const link = modal.getByRole('link', { name: 'Consultar no WhatsApp', exact: true })
      const destino = new URL(await link.getAttribute('href'))
      expect(destino.origin).toBe('https://wa.me')
      expect(destino.pathname).toBe('/5532998660951')
      expect(destino.searchParams.get('text')).toContain(`Acessório API sem ficha (código ${sistema.ids.semFicha})`)
      expect(await link.getAttribute('target')).toBe('_blank')
      expect(await link.getAttribute('rel')).toContain('noopener')
      await page.waitForTimeout(300)
      const caixa = await modal.boundingBox()
      expect(caixa.x).toBeGreaterThanOrEqual(0)
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura)
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(800)
      // Confere o destino sem abrir o WhatsApp nem enviar uma mensagem.
      await modal.getByRole('button', { name: 'Fechar', exact: true }).click()
      await expect(modal).toHaveCount(0)
      await expect(botao).toBeFocused()
    }
    expect(escritas).toEqual([])
  })
}
