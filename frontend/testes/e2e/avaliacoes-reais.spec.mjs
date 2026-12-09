import { createHash, randomUUID } from 'node:crypto'
import { test, expect } from './sistema.mjs'

async function admin(sistema) {
  const id=(await sistema.cliente.query("INSERT INTO clientes(nome,email,senha_hash,papel) VALUES('Admin avaliações',$1,'fixture','admin') RETURNING id",[`${randomUUID()}@fixture.example`])).rows[0].id
  const token=randomUUID()
  await sistema.cliente.query("INSERT INTO sessoes(token_hash,cliente_id,expira_em) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(token).digest('hex'),id])
  return {token,headers:{Origin:sistema.origem,Cookie:`sid=${token}`}}
}

test('feedback do site persiste no banco e somente o admin pode consultar', async({page,sistema,browser})=>{
  // Reaplicação aditiva deve preservar os dados e pedidos existentes.
  const {readFile}=await import('node:fs/promises')
  await sistema.cliente.query(await readFile(new URL('../../../backend/db/init/37_avaliacoes.sql',import.meta.url),'utf8'))
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('button',{name:'Avalie o site',exact:true}).click()
  await page.getByRole('radio',{name:'5 de 5',exact:true}).press('Space')
  await page.locator('#av-comentario').fill('Feedback privado persistido de teste')
  await page.getByRole('button',{name:'Enviar avaliação',exact:true}).click()
  await expect(page.getByText('Obrigado! Sua opinião ajuda a melhorar a loja.')).toBeVisible()
  expect((await sistema.cliente.query('SELECT comentario FROM avaliacoes_site')).rows[0].comentario).toBe('Feedback privado persistido de teste')
  const externo=await browser.newContext()
  try {
    expect((await externo.request.get(`${sistema.origem}/api/avaliacoes/site`)).status()).toBe(401)
    expect((await externo.request.post(`${sistema.origem}/api/avaliacoes/site`,{data:{nota:5}})).status()).toBe(403)
  } finally {await externo.close()}
  const a=await admin(sistema)
  await page.context().addCookies([{name:'sid',value:a.token,url:sistema.origem}])
  await page.goto('/admin/avaliacoes')
  await expect(page.getByText('“Feedback privado persistido de teste”')).toBeVisible()
  expect((await page.request.post('/api/avaliacoes/site',{headers:a.headers,data:{nota:6}})).status()).toBe(422)
})

test('avaliação exige compra entregue, moderação controla publicação e anonimização remove dados',async({page,sistema,browser})=>{
  const email=`${randomUUID()}@avaliacao.example`,senha='SenhaAvaliacaoFixture123!'
  const headers={Origin:sistema.origem}, produtoId=sistema.ids.aquario
  expect((await page.request.post('/api/auth/cadastro',{headers,data:{nome:'Comprador avaliação',email,senha,telefone:'32999990000',aceiteTermos:true}})).status()).toBe(202)
  expect((await page.request.post('/api/auth/login',{headers,data:{email,senha}})).status()).toBe(200)
  const caminho=`/api/avaliacoes/produtos/${produtoId}`
  expect((await page.request.post(caminho,{headers,data:{nota:5,nome:'Cliente',comentario:'Comentário aprovado de teste'}})).status()).toBe(403)
  expect((await page.request.get('/api/avaliacoes/site')).status()).toBe(403)
  const compra=await page.request.post('/api/vendas',{headers:{...headers,'Idempotency-Key':randomUUID()},data:{itens:[{produtoId,quantidade:1}],retirada:true,unidadeRetirada:'matosinhos',totalEsperado:12345}})
  expect(compra.status()).toBe(201)
  const venda=await compra.json()
  expect((await page.request.post(`/api/vendas/${venda.id}/pagamentos`,{headers})).status()).toBe(201)
  await sistema.confirmarPagamento(venda.id)
  const a=await admin(sistema)
  for(const status of ['em_separacao','pronta_retirada','entregue']) expect((await page.request.post(`/api/vendas/${venda.id}/status`,{headers:a.headers,data:{status}})).status()).toBe(200)
  const enviada=await page.request.post(caminho,{headers,data:{nota:5,nome:'Cliente',comentario:'Comentário aprovado de teste',publicada:true}})
  expect(enviada.status()).toBe(201)
  const avaliacao=await enviada.json()
  expect(avaliacao.publicada).toBe(false)
  expect((await (await page.request.get(caminho)).json())).toEqual([])
  expect((await (await page.request.get(`${caminho}/minha`)).json()).id).toBe(avaliacao.id)
  expect((await page.request.post(caminho,{headers,data:{nota:4}})).status()).toBe(409)
  await page.goto(`/loja/${produtoId}`)
  await expect(page.getByText('Você já enviou uma avaliação para este item.')).toBeVisible()
  await expect(page.getByText('Comentário aprovado de teste',{exact:true})).toHaveCount(0)
  expect((await page.request.patch(`/api/avaliacoes/produtos/${avaliacao.id}`,{headers,data:{publicada:true}})).status()).toBe(403)
  await page.context().addCookies([{name:'sid',value:a.token,url:sistema.origem}])
  await page.goto('/admin/avaliacoes')
  await page.getByRole('button',{name:'Publicar avaliação',exact:true}).click()
  await expect(page.getByRole('button',{name:'Ocultar avaliação',exact:true})).toBeVisible()
  const externo=await browser.newContext()
  try {
    const lista=await (await externo.request.get(sistema.origem+caminho)).json()
    expect(lista).toHaveLength(1);expect(lista[0].compraVerificada).toBe(true)
    expect(lista[0].clienteId).toBeUndefined()
    expect((await externo.request.get(`${sistema.origem}/api/avaliacoes/produtos`)).status()).toBe(401)
  } finally {await externo.close()}
  await page.getByRole('button',{name:'Ocultar avaliação',exact:true}).click()
  await expect(page.getByRole('button',{name:'Publicar avaliação',exact:true})).toBeVisible()
  expect(await (await page.request.get(caminho)).json()).toEqual([])
  // O mesmo gatilho da exclusão real da conta deve limpar os dados de avaliação.
  await sistema.cliente.query("UPDATE clientes SET nome='Cliente removido',email=NULL,telefone=NULL,senha_hash=NULL,ativo=false,anonimizado_em=now() WHERE email=$1",[email])
  const registro=(await sistema.cliente.query('SELECT cliente_id,nome,comentario,publicada FROM avaliacoes_produto WHERE id=$1',[avaliacao.id])).rows[0]
  expect(registro).toEqual({cliente_id:null,nome:'Cliente',comentario:null,publicada:false})
})
