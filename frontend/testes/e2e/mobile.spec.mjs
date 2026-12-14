import { createHash, randomUUID } from 'node:crypto'
import { test, expect } from './sistema.mjs'

async function conferirLargura(page, contexto) {
  await page.waitForTimeout(520) // Aguarda abertura das gavetas e entrada da página antes da medição.
  const resultado = await page.evaluate(() => {
    const largura = globalThis.document.documentElement.clientWidth
    const cortados = [...globalThis.document.querySelectorAll('main h1, main h2, main input, main select, main textarea, main button, main [role="tab"], header button, [role="dialog"] input, [role="dialog"] button')].filter(el => {
      const r = el.getBoundingClientRect()
      if (r.width < 8 || r.height < 8 || globalThis.getComputedStyle(el).visibility === 'hidden') return false
      for (let pai = el.parentElement; pai && pai !== globalThis.document.body; pai = pai.parentElement) {
        if (/(auto|scroll)/.test(globalThis.getComputedStyle(pai).overflowX) && pai.scrollWidth > pai.clientWidth + 1) return false
      }
      return r.left < -1 || r.right > largura + 1
    }).map(el => ({ texto: (el.getAttribute('aria-label') || el.textContent || el.name).slice(0, 100), classe: el.className }))
    return { largura, documento: globalThis.document.documentElement.scrollWidth, cortados }
  })
  expect.soft(resultado.documento, contexto).toBeLessThanOrEqual(resultado.largura + 1)
  expect.soft(resultado.cortados, contexto).toEqual([])
}

test('mobile: páginas públicas, detalhes e montador cabem na tela nos dois temas', async ({ page, sistema }, info) => {
  test.setTimeout(120000)
  const rotas = ['/', '/loja', '/peixes', `/loja/${sistema.ids.aquario}`, `/peixes/${sistema.ids.peixe}`, '/servicos', '/perguntas-frequentes', '/politicas/privacidade', '/politicas/entrega', '/entrar', '/criar-conta', '/esqueci-a-senha', '/meu-primeiro-aquario', '/meu-primeiro-aquario/montar']
  for (const tema of ['light', 'dark']) {
    await page.addInitScript(t => localStorage.setItem('aquarilandia-tema', t), tema)
    for (const rota of rotas) await test.step(`${tema}: ${rota}`, async () => {
      await page.goto(rota)
      await expect(page.locator('main h1').first()).toBeVisible()
      await page.evaluate(() => globalThis.document.fonts.ready)
      await page.waitForTimeout(180) // Animação de entrada antes de medir os controles.
      await conferirLargura(page, `${tema} ${rota}`)
      if (rota === '/') await page.screenshot({ path: info.outputPath(`inicio-${tema}.png`), fullPage: true })
    })
  }
})

test('mobile: menu por toque, troca de tema e busca chegam ao produto', async ({ page, sistema }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Abrir menu', exact: true }).tap()
  const menu = page.getByRole('dialog', { name: 'Menu', exact: true })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: /Usar tema/ }).tap()
  await menu.getByRole('button', { name: 'Loja', exact: true }).tap()
  await menu.getByRole('link', { name: 'Ver loja completa', exact: true }).tap()
  await expect(page).toHaveURL(/\/loja$/)
  await expect(menu).toHaveCount(0)
  await page.getByRole('button', { name: 'Buscar (atalho: tecla /)', exact: true }).tap()
  await page.getByRole('combobox', { name: 'Buscar produtos, peixes ou categorias' }).fill('Aquário API Ciclo 1')
  await page.getByRole('option', { name: /Aquário API Ciclo 1/ }).tap()
  await expect(page).toHaveURL(new RegExp(`/loja/${sistema.ids.aquario}$`))
  await conferirLargura(page, 'detalhe após busca')
})

test('mobile: filtros têm rolagem interna e confirmação acessível por toque', async ({ page }) => {
  await page.goto('/loja')
  await page.getByRole('button', { name: /^Filtros/ }).tap()
  const filtros = page.getByRole('dialog', { name: /^Filtros/ })
  await expect(filtros).toBeVisible()
  await conferirLargura(page, 'gaveta de filtros')
  await filtros.getByRole('button', { name: /Ver .* produtos/ }).tap()
  await expect(filtros).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Filtros/ })).toBeFocused()
})

test('mobile: carrinho permite alterar quantidade, cotar frete e continuar em tela baixa', async ({ page, sistema }, info) => {
  const anterior = (await sistema.cliente.query('SELECT estoque FROM produtos WHERE id=$1', [sistema.ids.aquario])).rows[0].estoque
  try {
    await sistema.cliente.query('UPDATE produtos SET estoque=3 WHERE id=$1', [sistema.ids.aquario])
    await page.goto(`/loja/${sistema.ids.aquario}`)
    await page.getByRole('button', { name: 'Adicionar ao carrinho', exact: true }).tap()
    await page.getByRole('button', { name: /^Abrir carrinho,/ }).tap()
    const carrinho = page.getByRole('dialog', { name: /Seu carrinho/ })
    await expect(carrinho).toBeVisible()
    await conferirLargura(page, 'carrinho')
    await carrinho.getByRole('button', { name: /Aumentar/ }).tap()
    await expect(carrinho.getByText('R$ 246,90', { exact: true }).first()).toBeVisible()
    await carrinho.getByPlaceholder('00000-000').fill('01001000')
    await carrinho.getByRole('button', { name: 'Calcular', exact: true }).tap()
    await expect(carrinho.getByText(/Econômico fixture/)).toBeVisible()
    await conferirLargura(page, 'carrinho com cotação')
    await page.screenshot({ path: info.outputPath('carrinho.png') })
    await carrinho.getByRole('button', { name: 'Finalizar compra', exact: true }).tap()
    await expect(page).toHaveURL(/\/checkout\/carrinho$/)
    await conferirLargura(page, 'resumo do carrinho')
  } finally {
    await sistema.cliente.query('UPDATE produtos SET estoque=$2 WHERE id=$1', [sistema.ids.aquario, anterior])
  }
})

test('mobile: orçamento cabe na tela com validação e confirmação real no banco', async ({ page, sistema }) => {
  await page.goto('/servicos')
  await page.getByRole('button', { name: /Solicitar orçamento/ }).first().tap()
  const modal = page.getByRole('dialog', { name: 'Solicitar orçamento', exact: true })
  await expect(modal).toBeVisible()
  await conferirLargura(page, 'orçamento')
  await modal.locator('#q-nome').fill('Cliente de teste mobile')
  await modal.locator('#q-tel').fill('32999990000')
  await expect(modal.getByRole('button', { name: /Enviar/ })).toBeEnabled()
  // Não envia mensagens nem cria registros na produção: a fixture usa banco isolado.
  const resposta = page.waitForResponse(r => r.url().includes('/api/orcamentos') && r.request().method() === 'POST')
  await modal.getByRole('button', { name: /Enviar/ }).tap()
  expect((await resposta).status()).toBe(201)
  await expect(page.getByRole('dialog', { name: 'Pedido enviado' })).toBeVisible()
  expect((await sistema.cliente.query("SELECT count(*)::int AS n FROM orcamentos WHERE nome='Cliente de teste mobile'")).rows[0].n).toBe(1)
})

test('mobile: painel da dona e formulário de produto permanecem acessíveis', async ({ page, sistema }, info) => {
  const id = (await sistema.cliente.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Dona teste mobile',$1,'fixture','admin') RETURNING id", [`${randomUUID()}@mobile.example`])).rows[0].id
  const token = randomUUID()
  await sistema.cliente.query("INSERT INTO sessoes(token_hash,cliente_id,expira_em) VALUES($1,$2,now()+interval '1 hour')", [createHash('sha256').update(token).digest('hex'), id])
  await page.context().addCookies([{ name: 'sid', value: token, url: sistema.origem }])
  for (const rota of ['/admin', '/admin/produtos', '/admin/produtos/novo', '/admin/estoque', '/admin/pedidos', '/admin/orcamentos', '/admin/clientes', '/admin/avaliacoes']) {
    await page.goto(rota)
    await expect(page.getByRole('heading', { name: 'Painel do administrador', exact: true })).toBeVisible()
    await page.waitForTimeout(200)
    await conferirLargura(page, rota)
    if (rota === '/admin/produtos/novo') await page.screenshot({ path: info.outputPath('admin-produto.png'), fullPage: true })
  }
})

test('mobile: montador seleciona item e abre lista sem perder os controles', async ({ page, sistema }) => {
  // Os testes anteriores compram itens da fixture. Isola a disponibilidade desta revisão visual.
  const anterior = (await sistema.cliente.query('SELECT estoque,ativo FROM produtos WHERE id=$1', [sistema.ids.aquario])).rows[0]
  try {
    await sistema.cliente.query('UPDATE produtos SET estoque=3,ativo=true WHERE id=$1', [sistema.ids.aquario])
    await page.goto('/meu-primeiro-aquario/montar')
    await page.getByRole('button', { name: /^Escolher.*Aquário API Ciclo 1/ }).tap()
    await page.getByRole('button', { name: /^Ver lista/ }).tap()
    const lista = page.getByRole('dialog', { name: 'Lista da montagem' })
    await expect(lista).toBeVisible()
    await conferirLargura(page, 'lista da montagem')
    await expect(lista.getByRole('button', { name: 'Adicionar ao carrinho', exact: true })).toBeEnabled()
    await lista.getByRole('button', { name: 'Fechar', exact: true }).tap()
    await expect(lista).toHaveCount(0)
  } finally {
    await sistema.cliente.query('UPDATE produtos SET estoque=$2,ativo=$3 WHERE id=$1', [sistema.ids.aquario, anterior.estoque, anterior.ativo])
  }
})

test('mobile: busca continua utilizável em tela baixa e mostra o último resultado', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 400 })
  await page.goto('/loja')
  await page.getByRole('button', { name: 'Buscar (atalho: tecla /)', exact: true }).tap()
  await page.getByRole('combobox', { name: 'Buscar produtos, peixes ou categorias' }).fill('Aquário')
  const resultados = page.getByRole('option')
  await expect(resultados).toHaveCount(8)
  const busca = page.getByRole('dialog', { name: 'Buscar no site' })
  const caixa = await busca.boundingBox()
  expect(caixa.y).toBeGreaterThanOrEqual(0)
  expect(caixa.y + caixa.height).toBeLessThanOrEqual(400)
  await busca.getByRole('button', { name: 'Fechar', exact: true }).tap()
  await expect(busca).toHaveCount(0)
  await page.getByRole('button', { name: 'Buscar (atalho: tecla /)', exact: true }).tap()
  await page.getByRole('combobox', { name: 'Buscar produtos, peixes ou categorias' }).fill('Aquário')
  await expect(resultados).toHaveCount(8)
  await resultados.last().tap()
  await expect(busca).toHaveCount(0)
  await expect(page).toHaveURL(/\/loja\/\d+$/)
})
