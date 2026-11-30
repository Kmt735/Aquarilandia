import { test, expect, entrar } from './admin-sistema.mjs'

const detalhes = 'Cidade/bairro: São João del Rei, Centro\nLocal: recepção de escritório\nPorte: cerca de 100 L\nPrevisão de início: dezembro'
const confirmar = 'Solicitação de orçamento de locação recebida'
test.beforeEach(async ({ sistema }) => {
  // Cada cenário tem seu limite independente; a política real continua coberta no backend.
  const { limiteOrcamento } = await import('../../../backend/dist/middlewares/rateLimit.js')
  limiteOrcamento.resetKey('127.0.0.1')
  expect(sistema.origem).toMatch(/^http:\/\/127\.0\.0\.1:/)
})
async function preencher(page, nome, mensagem = detalhes) {
  await page.getByLabel('Seu nome').fill(nome)
  await page.getByLabel('Celular com WhatsApp').fill('32999990000')
  await page.getByLabel('Detalhes da locação').fill(mensagem)
}
async function abrirLocacao(page) {
  await page.goto('/servicos')
  const botao = page.getByRole('button', { name: 'Solicitar orçamento de locação', exact: true })
  await botao.focus()
  await page.keyboard.press('Enter')
  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByRole('combobox', { name: 'Serviço' })).toHaveText('Locação de aquários')
  await expect(dialogo.getByText(/Se quiser, informe cidade\/bairro/)).toBeVisible()
  await expect(page.getByLabel('Detalhes da locação')).toHaveAttribute('maxlength', '1000')
  return dialogo
}
async function retratoComercial(cliente) {
  return (await cliente.query(`SELECT
    (SELECT jsonb_agg(jsonb_build_array(id,estoque,ativo) ORDER BY id) FROM produtos) AS produtos,
    (SELECT count(*)::int FROM vendas) AS vendas,
    (SELECT count(*)::int FROM itens_venda) AS itens,
    (SELECT count(*)::int FROM pagamentos) AS pagamentos,
    (SELECT count(*)::int FROM operacoes_estoque) AS operacoes,
    (SELECT count(*)::int FROM movimentacoes_estoque) AS movimentos`)).rows[0]
}
for (const [dispositivo, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  for (const tema of ['light', 'dark']) {
    test(`locação ${dispositivo}/${tema}: visitante solicita e admin lê detalhes reais, sem efeito comercial`, async ({ page, browser, sistema, contas }, info) => {
      await page.setViewportSize(viewport)
      await page.addInitScript(tema => localStorage.setItem('aquarilandia-tema', tema), tema)
      const antes = await retratoComercial(sistema.cliente)
      const nome = `Solicitante ${dispositivo} ${tema}`
      await page.goto('/servicos')
      const cartao = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Locação de aquários', exact: true }) })
      await expect(cartao.getByText('Manutenção inclusa, sem compromisso de compra.')).toBeVisible()
      await expect(cartao.getByText('sob orçamento', { exact: true })).toBeVisible()
      await expect(cartao).toContainText('Disponibilidadea confirmar')
      await expect(page.getByText('Em breve', { exact: true })).toHaveCount(0)
      expect(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth)).toBe(true)
      await cartao.screenshot({ path: info.outputPath(`servico-${dispositivo}-${tema}.png`) })
      const dialogo = await abrirLocacao(page)
      await preencher(page, nome)
      await expect(page.getByLabel('Detalhes da locação')).toHaveAttribute('aria-describedby', 'q-msg-ajuda')
      await dialogo.screenshot({ path: info.outputPath(`formulario-${dispositivo}-${tema}.png`) })
      const resposta = page.waitForResponse(r => r.url().endsWith('/api/orcamentos') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Enviar pedido de orçamento', exact: true }).click()
      const criada = await resposta
      expect(criada.status()).toBe(201)
      expect(criada.request().postDataJSON().servico).toBe('locacao')
      const pedido = await criada.json()
      expect((await sistema.cliente.query('SELECT servico,mensagem,status FROM orcamentos WHERE id=$1', [pedido.id])).rows[0])
        .toEqual({ servico: 'Locação de aquários', mensagem: detalhes, status: 'novo' })
      await expect(dialogo.getByText(confirmar, { exact: true })).toBeVisible()
      await expect(dialogo.getByText(`Solicitação #${pedido.id}`, { exact: true })).toBeVisible()
      const negada = await page.request.get(`${sistema.origem}/api/orcamentos`)
      expect(negada.status()).toBe(401)
      expect(await negada.text()).not.toContain(detalhes)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: 'Solicitar orçamento de locação', exact: true })).toBeFocused()
      const contextoCliente = await browser.newContext()
      try {
        expect((await contextoCliente.request.post(`${sistema.origem}/api/auth/login`, {
          headers: { Origin: sistema.origem }, data: { email: contas.clienteEmail, senha: contas.senha },
        })).status()).toBe(200)
        const proibida = await contextoCliente.request.get(`${sistema.origem}/api/orcamentos`)
        expect(proibida.status()).toBe(403)
        expect(await proibida.text()).not.toContain(nome)
      } finally { await contextoCliente.close() }
      await entrar(page, contas)
      await expect(page).toHaveURL(/\/admin/)
      await page.goto('/admin/orcamentos')
      await page.getByLabel('Buscar orçamento').fill(nome)
      await page.getByRole('button', { name: 'Buscar', exact: true }).click()
      await expect(page.getByRole('heading', { name: nome, exact: true })).toBeVisible()
      await expect(page.getByText('Locação de aquários', { exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Ver e editar', exact: true }).click()
      await expect(page.getByRole('dialog').getByRole('heading', { name: `Orçamento #${pedido.id}`, exact: true })).toBeVisible()
      await expect(page.getByLabel('Mensagem e detalhes da solicitação')).toHaveValue(detalhes)
      expect(await retratoComercial(sistema.cliente)).toEqual(antes)
    })
  }
}
test('registro pendente não confirma sucesso nem aceita dois envios simultâneos', async ({ page, sistema }) => {
  await abrirLocacao(page)
  await preencher(page, 'Solicitante aguardando banco', '')
  let envios = 0
  page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/api/orcamentos')) envios++ })
  const resposta = page.waitForResponse(r => r.url().endsWith('/api/orcamentos') && r.request().method() === 'POST')
  await sistema.cliente.query('BEGIN')
  try {
    await sistema.cliente.query('LOCK TABLE orcamentos IN SHARE MODE')
    await page.getByRole('button', { name: 'Enviar pedido de orçamento', exact: true }).click()
    await expect.poll(async () => Number((await sistema.cliente.query("SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE 'INSERT INTO orcamentos%'")).rows[0].count)).toBeGreaterThan(0)
    await expect(page.getByRole('button', { name: 'Enviando…', exact: true })).toBeDisabled()
    await expect(page.getByText(confirmar, { exact: true })).toHaveCount(0)
    expect((await sistema.cliente.query("SELECT count(*)::int AS total FROM orcamentos WHERE nome='Solicitante aguardando banco'")).rows[0].total).toBe(0)
    await page.locator('form').filter({ has: page.locator('#q-nome') }).evaluate(form => { form.requestSubmit(); form.requestSubmit() })
    expect(envios).toBe(1)
    await sistema.cliente.query('COMMIT')
  } finally { await sistema.cliente.query('ROLLBACK') }
  expect((await resposta).status()).toBe(201)
  await expect(page.getByText(confirmar, { exact: true })).toBeVisible()
  expect((await sistema.cliente.query("SELECT mensagem FROM orcamentos WHERE nome='Solicitante aguardando banco'")).rows).toEqual([{ mensagem: null }])
  expect(envios).toBe(1)
})
test('falha real do PostgreSQL mantém os campos e permite nova tentativa sem sucesso antecipado', async ({ page, sistema }) => {
  await abrirLocacao(page)
  await preencher(page, 'Solicitante preservado')
  await sistema.cliente.query('ALTER TABLE orcamentos RENAME TO orcamentos_indisponiveis')
  try {
    const falha = page.waitForResponse(r => r.url().endsWith('/api/orcamentos') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Enviar pedido de orçamento', exact: true }).click()
    expect((await falha).status()).toBe(500)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByText(confirmar, { exact: true })).toHaveCount(0)
    await expect(page.getByLabel('Seu nome')).toHaveValue('Solicitante preservado')
    await expect(page.getByLabel('Detalhes da locação')).toHaveValue(detalhes)
    await expect(page.getByRole('combobox', { name: 'Serviço' })).toHaveText('Locação de aquários')
  } finally { await sistema.cliente.query('ALTER TABLE orcamentos_indisponiveis RENAME TO orcamentos') }
  const resposta = page.waitForResponse(r => r.url().endsWith('/api/orcamentos') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Enviar pedido de orçamento', exact: true }).click()
  expect((await resposta).status()).toBe(201)
  await expect(page.getByText(confirmar, { exact: true })).toBeVisible()
  expect((await sistema.cliente.query("SELECT mensagem FROM orcamentos WHERE nome='Solicitante preservado'")).rows).toEqual([{ mensagem: detalhes }])
})
test('solicitação de montagem continua usando o mesmo formulário e persistência', async ({ page, sistema }) => {
  await page.goto('/servicos')
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Montagem de aquários', exact: true }) }).getByRole('button', { name: /Solicitar orçamento/ }).click()
  await expect(page.getByRole('combobox', { name: 'Serviço' })).toHaveText('Montagem de aquários')
  await page.getByLabel('Seu nome').fill('Solicitante de montagem')
  await page.getByLabel('Celular com WhatsApp').fill('32999990000')
  await page.getByLabel('Conte um pouco do que precisa').fill('Projeto de 80 L')
  const resposta = page.waitForResponse(r => r.url().endsWith('/api/orcamentos') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Enviar pedido de orçamento', exact: true }).click()
  expect((await resposta).status()).toBe(201)
  await expect(page.getByText('Recebemos seu pedido, Solicitante!', { exact: true })).toBeVisible()
  expect((await sistema.cliente.query("SELECT servico,mensagem FROM orcamentos WHERE nome='Solicitante de montagem'")).rows).toEqual([{ servico: 'Montagem de aquários', mensagem: 'Projeto de 80 L' }])
})
