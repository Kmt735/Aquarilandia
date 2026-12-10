import assert from 'node:assert/strict'
import { afterEach, it, mock } from 'node:test'
import { env } from '../src/config/env.ts'
import { assinaturaCotacao, conferirCotacaoNacional, lerCotacoes, prepararCotacaoNacional } from '../src/modulos/vendas/melhor-envio.ts'
const original={...env}
afterEach(()=>{mock.restoreAll();Object.assign(env,original)})
const item={produtoId:9,categoria:'acessorios',quantidade:3,precoUnitario:1234,logistica:{produtoId:9,pesoG:250,comprimentoCm:15,larguraCm:10,alturaCm:5,prazoPreparacaoDias:2,envioConvencional:true}}
const resposta=(m={})=>({id:1,name:'PAC',price:'99.99',custom_price:'15.21',currency:'R$',custom_delivery_time:3,custom_delivery_range:{min:2,max:4},company:{id:1,name:'Correios'},packages:[{weight:'0.75',dimensions:{length:20,width:15,height:10}}],...m})
function configurar(){Object.assign(env,{melhorEnvioAtivo:true,melhorEnvioToken:'token-fixture-privado',melhorEnvioCepOrigem:'36305146',melhorEnvioEmailContato:'fixture@example.invalid',melhorEnvioAmbiente:'producao'})}
it('tarifa customizada vira centavos; maior prazo e volumes são preservados',()=>{
  const [o]=lerCotacoes([resposta(),resposta({id:2,error:'Indisponível'})],2)
  assert.equal(o.frete,1521);assert.equal(o.prazoDias,6);assert.equal(o.servicoFrete.id,'melhorenvio-1')
  assert.equal(o.servicoFrete.rastreioCorreios,true)
  assert.deepEqual(o.servicoFrete.pacotes,[{pesoKg:.75,comprimentoCm:20,larguraCm:15,alturaCm:10}])
  for(const valor of [undefined,null,'invalido','1.001',-10,'99999999.99']) assert.throws(()=>lerCotacoes([resposta({custom_price:valor})],0))
  for(const alteracao of [{currency:'USD'},{packages:[]},{packages:[{weight:1,dimensions:{length:-1,width:5,height:5}}]}]) assert.throws(()=>lerCotacoes([resposta(alteracao)],0))
})
it('endpoint fixo recebe produtos e CEPs; cache não permite alterar a tarifa guardada',async()=>{
  configurar()
  const f=mock.method(globalThis,'fetch',async(url,opcoes)=>{
    assert.equal(url,'https://melhorenvio.com.br/api/v2/me/shipment/calculate')
    assert.equal(opcoes.method,'POST');assert.equal(opcoes.redirect,'error')
    assert.equal(opcoes.headers.Authorization,'Bearer token-fixture-privado')
    assert.match(opcoes.headers['User-Agent'],/fixture@example.invalid/)
    const body=JSON.parse(opcoes.body)
    assert.deepEqual(body.from,{postal_code:'36305146'});assert.deepEqual(body.to,{postal_code:'01001001'})
    assert.deepEqual(body.products,[{id:'9',width:10,height:5,length:15,weight:.25,insurance_value:12.34,quantity:3}])
    assert.equal(body.customer,undefined)
    return new Response(JSON.stringify([resposta()]))
  })
  const c=await prepararCotacaoNacional({cep:'01001001',municipioIbge:'3550308'},[item])
  assert.equal(c.opcoes[0].frete,1521);c.opcoes[0].frete=1
  const repetida=await prepararCotacaoNacional({cep:'01001001',municipioIbge:'3550308'},[item])
  assert.equal(repetida.opcoes[0].frete,1521);assert.equal(f.mock.callCount(),1)
})
it('peixe, logística ausente e produto não habilitado bloqueiam todo o pedido antes da rede',async()=>{
  configurar();const f=mock.method(globalThis,'fetch',async()=>{throw new Error('Não deveria chamar')})
  for(const i of [{...item,categoria:'peixes'},{...item,logistica:undefined},{...item,precoUnitario:undefined},{...item,logistica:{...item.logistica,envioConvencional:false}}]) {
    await assert.rejects(prepararCotacaoNacional({cep:'01001002',municipioIbge:'3550308'},[item,i]),e=>e.statusCode===422)
  }
  assert.equal(f.mock.callCount(),0)
  assert.equal(await prepararCotacaoNacional({cep:'36305146',municipioIbge:'3162500'},[item]),undefined)
})
it('mudança de destino, preço, quantidade, preparação ou embalagem invalida cotação anterior',()=>{
  configurar()
  const c={assinatura:assinaturaCotacao('01001003',[item]),opcoes:lerCotacoes([resposta()],2),validaAte:Date.now()+60000}
  assert.equal(conferirCotacaoNacional(c,'01001003',[item])[0].frete,1521)
  for(const i of [{...item,quantidade:1},{...item,precoUnitario:100},{...item,logistica:{...item.logistica,pesoG:500}},{...item,logistica:{...item.logistica,prazoPreparacaoDias:3}}]) assert.throws(()=>conferirCotacaoNacional(c,'01001003',[i]),e=>e.statusCode===409)
  assert.throws(()=>conferirCotacaoNacional(c,'01001004',[item]),e=>e.statusCode===409)
  assert.throws(()=>conferirCotacaoNacional({...c,validaAte:0},'01001003',[item]),e=>e.statusCode===409)
})
it('recusa, timeout e resposta malformada não geram preço nem expõem token ou corpo',async()=>{
  configurar();mock.method(console,'error',()=>{})
  for(const [indice,acao] of [async()=>new Response('token-fixture-privado',{status:401}),async()=>{throw new Error('token-fixture-privado')},async()=>new Response('{invalido')].entries()) {
    const f=mock.method(globalThis,'fetch',acao)
    await assert.rejects(prepararCotacaoNacional({cep:`0100101${indice}`,municipioIbge:'3550308'},[item]),e=>e.statusCode===503 && !e.message.includes('token-fixture'))
    f.mock.restore()
  }
})
