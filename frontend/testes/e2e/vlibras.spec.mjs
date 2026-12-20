import { createRequire } from 'node:module'
import { test, expect } from './sistema.mjs'

const requireBackend = createRequire(new URL('../../../backend/package.json', import.meta.url))
const sharp = requireBackend('sharp')

// Reproduz o lançador da versão 7.12.2: Shadow DOM, posição fixa e z-index interno alto.
// Cor sentinela permite detectar sobreposição VISUAL mesmo quando o Radix bloqueia o toque externo.
// Não carrega o avatar nem faz chamadas ao provedor durante os testes.
const widget = `
window.VLibras = { Widget: function () {
  if (document.getElementById('vlibras-access-wrapper')) return;
  const host = document.createElement('div');
  host.id = 'vlibras-access-wrapper';
  host.attachShadow({ mode: 'open' }).innerHTML = '\
    <style>#vlibras-access { position:fixed; right:10px; top:calc(50vh - 20px); width:40px; height:40px; z-index:2147483639; } \
    button { width:40px; height:40px; border:0; padding:0; border-radius:8px; background:rgb(255,0,255); }</style>\
    <div id="vlibras-access"><button id="vlibras-button" aria-label="Abrir tradutor de Libras"></button></div>';
  host.shadowRoot.querySelector('button').onclick = () => host.dataset.aberturas = String(Number(host.dataset.aberturas || 0) + 1);
  document.body.appendChild(host);
} };
`

async function corDoBotao(page) {
  await page.evaluate(() => globalThis.document.fonts.ready)
  await page.waitForTimeout(150)
  const r = await page.locator('#vlibras-button').boundingBox()
  const captura = await page.screenshot()
  const cor = await sharp(captura).extract({ left: Math.floor(r.x + r.width / 2), top: Math.floor(r.y + r.height / 2), width: 1, height: 1 }).removeAlpha().raw().toBuffer()
  return [...cor]
}

for (const [largura, tema] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
  test(`VLibras ${largura}px ${tema}: lista e modal não são cobertos e botão volta ao fechar`, async ({ page }, info) => {
    await page.setViewportSize({ width: largura, height: 900 })
    await page.addInitScript(t => globalThis.localStorage.setItem('aquarilandia-tema', t), tema)
    await page.route('https://cdn.jsdelivr.net/**/vlibras-plugin.js', route => route.fulfill({ contentType: 'application/javascript', body: widget }))
    await page.goto('/meu-primeiro-aquario/montar')
    const botao = page.locator('#vlibras-button')
    await expect(botao).toBeVisible()
    await botao.click()
    await expect(page.locator('#vlibras-access-wrapper')).toHaveAttribute('data-aberturas', '1')
    expect(await corDoBotao(page)).toEqual([255, 0, 255])

    await page.getByRole('button', { name: /^Escolher.*Aquário API Ciclo 1/ }).click()
    let resumo
    if (largura < 900) {
      await page.getByRole('button', { name: /^Ver lista/ }).click()
      resumo = page.getByRole('dialog', { name: 'Lista da montagem' })
      await expect(resumo).toBeVisible()
      await page.waitForTimeout(550) // Captura somente após a animação da gaveta.
      expect(await corDoBotao(page)).not.toEqual([255, 0, 255])
      // Controle positivo: sem a correção, o botão volta a ser desenhado sobre a gaveta.
      const estiloAntigo = await page.addStyleTag({ content: '#vlibras-access-wrapper { position:static !important; z-index:auto !important; }' })
      expect(await corDoBotao(page)).toEqual([255, 0, 255])
      await estiloAntigo.evaluate(el => el.remove())
      expect(await corDoBotao(page)).not.toEqual([255, 0, 255])
      await page.screenshot({ path: info.outputPath(`lista-${largura}.png`) })
    } else {
      resumo = page.getByRole('complementary', { name: 'Resumo da montagem' })
    }

    await resumo.getByRole('button', { name: 'Começar de novo', exact: true }).click()
    const confirmar = page.getByRole('dialog', { name: 'Começar de novo?' })
    await expect(confirmar).toBeVisible()
    await page.waitForTimeout(250)
    expect(await corDoBotao(page)).not.toEqual([255, 0, 255])
    await confirmar.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(confirmar).toHaveCount(0)

    const remover = resumo.getByRole('button', { name: 'Remover Aquário API Ciclo 1', exact: true })
    if (largura < 900) await remover.tap(); else await remover.click()
    const montagem = await page.evaluate(() => JSON.parse(globalThis.localStorage.getItem('aquarilandia-monte-aquario-v1')))
    expect(montagem.escolhas.aquario).toEqual([])
    if (largura < 900) {
      await resumo.getByRole('button', { name: 'Fechar', exact: true }).click()
      await expect(resumo).toHaveCount(0)
    }
    expect(await corDoBotao(page)).toEqual([255, 0, 255])
    await botao.click()
    await expect(page.locator('#vlibras-access-wrapper')).toHaveAttribute('data-aberturas', '2')
  })
}
