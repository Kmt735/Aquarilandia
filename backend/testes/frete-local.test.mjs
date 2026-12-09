import assert from 'node:assert/strict'
import { it } from 'node:test'
import { calcularEntregaLocal } from '../src/modulos/vendas/frete.local.ts'

const local = { municipioIbge: '3162500' }
it('cobra a tarifa aprovada por bairro, com aliases e acentos, por pedido', () => {
  for (const [bairro, valor] of [
    ['Centro',800], ['Matosinhos',700], ['MATOZINHOS',700], ['tejuco',1200],
    ['Tijuco',1200], ['Bairro Fábricas',700], ['Colonia do Marcal',1200],
    ['Vila Jardim São José',1500], ['Nossa Senhora da Conceição',1300],
    ['Residencial São José Operário',1200], ['São José Operário',1300],
  ]) {
    const r = calcularEntregaLocal({...local,bairro})
    assert.equal(r.frete,valor,bairro)
    assert.equal(r.prazoDias,2)
    assert.equal(r.servicoFrete.id,'entrega-local')
  }
})
it('não oferece tarifa para outro município, bairro ausente, desconhecido ou zona rural sem preço', () => {
  for (const destino of [{municipioIbge:'3550308',bairro:'Centro'},local,
    {...local,bairro:'Local não cadastrado'}, {...local,bairro:'Zona Rural'}, {...local,bairro:'__proto__'}]) {
    assert.throws(()=>calcularEntregaLocal(destino),e=>e.statusCode===422)
  }
})
it('bairro consultado pelo CEP impede substituir tarifa por um bairro mais barato', () => {
  assert.equal(calcularEntregaLocal({...local,bairroCep:'Matozinhos',bairro:'Matosinhos'}).frete,700)
  assert.equal(calcularEntregaLocal({...local,bairroCep:'Centro'}).frete,800)
  assert.throws(()=>calcularEntregaLocal({...local,bairroCep:'Colônia do Marçal',bairro:'Matosinhos'}),e=>e.statusCode===422)
  assert.throws(()=>calcularEntregaLocal({...local,bairroCep:'Local sem tarifa',bairro:'Matosinhos'}),e=>e.statusCode===422)
})
