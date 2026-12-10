import { randomUUID } from 'node:crypto'
import { test, expect } from './sistema.mjs'

async function abrirFormulario(page,sistema) {
  const email=`${randomUUID()}@cep.example`,senha='SenhaFixtureCep123!',headers={Origin:sistema.origem}
  expect((await page.request.post('/api/auth/cadastro',{headers,data:{nome:'Cliente CEP',email,senha,telefone:'32999990000',aceiteTermos:true}})).status()).toBe(202)
  expect((await page.request.post('/api/auth/login',{headers,data:{email,senha}})).status()).toBe(200)
  await page.goto('/minha-conta/enderecos')
  await page.getByRole('button',{name:'Adicionar endereço',exact:true}).click()
}
const completo={cep:'01001000',logradouro:'Praça da Sé',bairro:'Sé',cidade:'São Paulo',uf:'SP',municipioIbge:'3550308'}

test('CEP preenche endereço, limpa erros e mantém número/complemento; CEP genérico admite preenchimento manual',async({page,sistema})=>{
  await abrirFormulario(page,sistema)
  await page.route('**/api/frete/cep/*',route=>route.fulfill({json:route.request().url().endsWith('36300000')
    ? {cep:'36300000',cidade:'São João del Rei',uf:'MG',municipioIbge:'3162500'} : completo}))
  await page.getByRole('button',{name:'Salvar endereço',exact:true}).click()
  await page.locator('#end-numero').fill('123')
  await page.locator('#end-complemento').fill('Loja 2')
  await page.locator('#end-cep').fill('01001000')
  await expect(page.locator('#end-logradouro')).toHaveValue('Praça da Sé')
  await expect(page.locator('#end-bairro')).toHaveValue('Sé')
  await expect(page.locator('#end-cidade')).toHaveValue('São Paulo')
  await expect(page.locator('#end-uf')).toHaveValue('SP')
  await expect(page.locator('#end-logradouro')).not.toHaveAttribute('aria-invalid','true')
  await expect(page.locator('#end-numero')).toHaveValue('123')
  await expect(page.locator('#end-complemento')).toHaveValue('Loja 2')
  await page.locator('#end-cep').fill('36300000')
  await expect(page.locator('#end-cidade')).toHaveValue('São João del Rei')
  await expect(page.locator('#end-logradouro')).toHaveValue('')
  await expect(page.locator('#end-bairro')).toHaveValue('')
  await page.locator('#end-logradouro').fill('Rua informada pelo cliente')
  await expect(page.locator('#end-logradouro')).toHaveValue('Rua informada pelo cliente')
})

test('consulta antiga não sobrescreve CEP novo; falha libera o formulário manual',async({page,sistema})=>{
  await abrirFormulario(page,sistema)
  let iniciada
  const iniciou=new Promise(resolve=>{iniciada=resolve})
  await page.route('**/api/frete/cep/*',async route=>{
    if(route.request().url().endsWith('01001000')) {
      iniciada();await new Promise(resolve=>setTimeout(resolve,350))
      await route.fulfill({json:completo}).catch(()=>{})
    } else if(route.request().url().endsWith('30100000')) {
      await route.fulfill({json:{cep:'30100000',logradouro:'Rua Fixture MG',bairro:'Centro',cidade:'Belo Horizonte',uf:'MG',municipioIbge:'3106200'}})
    } else await route.fulfill({status:503,json:{erro:'Consulta indisponível'}})
  })
  await page.locator('#end-cep').fill('01001000');await iniciou
  await page.locator('#end-cep').fill('30100000')
  await expect(page.locator('#end-cidade')).toHaveValue('Belo Horizonte')
  // Aguarda também a resposta antiga; a consulta cancelada não pode substituir o endereço novo.
  await page.waitForTimeout(500)
  await expect(page.locator('#end-logradouro')).toHaveValue('Rua Fixture MG')
  await page.locator('#end-cep').fill('01001001')
  await expect(page.getByRole('status').filter({hasText:'preencher os campos manualmente'})).toBeVisible()
  await expect(page.locator('#end-cidade')).toBeEnabled()
  await page.locator('#end-cidade').fill('Cidade manual')
  await expect(page.locator('#end-cidade')).toHaveValue('Cidade manual')
})
