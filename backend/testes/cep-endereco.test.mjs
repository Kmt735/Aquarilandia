import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, afterEach, before, it, mock } from 'node:test'
import { app } from '../src/app.ts'
import { cepService } from '../src/modulos/vendas/cep.service.ts'
import { AppError } from '../src/utils/AppError.ts'
let servidor, base
before(async()=>{servidor=app.listen(0,'127.0.0.1');await once(servidor,'listening');base=`http://127.0.0.1:${servidor.address().port}/api/frete/cep/`})
after(async()=>{await new Promise(r=>servidor.close(r))})
afterEach(()=>mock.restoreAll())
it('consulta pública devolve endereço pelo backend sem exigir sessão',async()=>{
  const endereco={cep:'01001000',logradouro:'Praça da Sé',bairro:'Sé',cidade:'São Paulo',uf:'SP',municipioIbge:'3550308'}
  mock.method(cepService,'consultar',async cep=>{assert.equal(cep,'01001000');return endereco})
  const r=await fetch(base+'01001000')
  assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(await r.json(),endereco)
})
it('CEP incompleto é rejeitado antes de consultar o provedor',async()=>{
  // O fetch de teste também usa o servidor local, então o serviço não deve chegar a fazer outra chamada.
  const r=await fetch(base+'123')
  assert.equal(r.status,422);assert.equal((await r.json()).detalhes.cep,'Informe um CEP com 8 números.')
})
it('CEP não encontrado e indisponibilidade mantêm status e permitem aviso no formulário',async()=>{
  for(const status of [422,503]) {
    mock.method(cepService,'consultar',async()=>{throw new AppError('Consulta indisponível',status)})
    const r=await fetch(base+'99999999');assert.equal(r.status,status)
    assert.equal((await r.json()).erro,'Consulta indisponível')
    mock.restoreAll()
  }
})
