import assert from 'node:assert/strict'
import { it } from 'node:test'
import { calcularEntregaLocal } from '../src/modulos/vendas/frete.local.ts'

const local = { municipioIbge: '3162500' }
it('cobra a tarifa aprovada por bairro, com aliases e acentos, por pedido', () => {
  for (const [bairro, valor] of [
    ['Centro',700], ['Matosinhos',700], ['MATOZINHOS',700], ['tejuco',800],
    ['Tijuco',800], ['Bairro Fábricas',700], ['Colonia do Marcal',1500],
    ['Vila Jardim São José',1200], ['Nossa Senhora da Conceição',1800],
    ['Residencial São José Operário',1000], ['São José Operário',900],
    ['Caiçaras',1300], ['Cidade Verde',800], ['Vila Militar',800],
    ['Colônia do Giarola',1800], ['Alto das Mercês',700], ['Guarda-Mor',800],
  ]) {
    const r = calcularEntregaLocal({...local,bairro})
    assert.equal(r.frete,valor,bairro)
    assert.equal(r.prazoDias,2)
    assert.equal(r.servicoFrete.id,'entrega-local')
  }
})
it('não oferece tarifa para outro município, bairro ausente, desconhecido ou zona rural sem preço', () => {
  for (const destino of [{municipioIbge:'3550308',bairro:'Centro'},local,
    {...local,bairro:'Local não cadastrado'}, {...local,bairro:'Zona Rural'}, {...local,bairro:'__proto__'},
    {...local,bairro:'Água Limpa'}, {...local,bairro:'São Pedro'},
    {...local,bairroCep:'Agua Limpa'}, {...local,bairroCep:'Sao Pedro'}]) {
    assert.throws(()=>calcularEntregaLocal(destino),e=>e.statusCode===422)
  }
})
it('bairro consultado pelo CEP impede substituir tarifa por um bairro mais barato', () => {
  assert.equal(calcularEntregaLocal({...local,bairroCep:'Matozinhos',bairro:'Matosinhos'}).frete,700)
  assert.equal(calcularEntregaLocal({...local,bairroCep:'Centro'}).frete,700)
  assert.throws(()=>calcularEntregaLocal({...local,bairroCep:'Colônia do Marçal',bairro:'Matosinhos'}),e=>e.statusCode===422)
  assert.throws(()=>calcularEntregaLocal({...local,bairroCep:'Local sem tarifa',bairro:'Matosinhos'}),e=>e.statusCode===422)
})
it('nomes postais com complemento usam o bairro aprovado sem confundir bairros vizinhos', () => {
  for (const [bairroCep,bairro,valor] of [
    ['Água Geral (Tejuco)','Água Geral',1000],
    ['Águas Férreas (Tejuco)','Águas Férreas',1000],
    ['Jardim Colônia (Colônia do Marçal)','Jardim Colônia',1400],
    ['Vila São Vicente (Colônia do Marçal)','Vila São Vicente',1200],
    ['Residencial São José Operário (Tejuco)','Residencial São José Operário',1000],
    ['Parque São João Del Rey (Colônia do Marçal)','Parque São João del-Rei',1100],
    ['Vila do Carmo (Colonia do Marçal)','Vila do Carmo',1000],
  ]) {
    assert.equal(calcularEntregaLocal({...local,bairroCep}).frete,valor,bairroCep)
    assert.equal(calcularEntregaLocal({...local,bairroCep,bairro}).frete,valor,bairroCep)
  }
  for(const bairroCep of ['São Pedro (Colônia do Marçal)','Água Limpa','Centro (bairro desconhecido)']) {
    assert.throws(()=>calcularEntregaLocal({...local,bairroCep}),e=>e.statusCode===422)
  }
  assert.throws(()=>calcularEntregaLocal({...local,bairroCep:'Jardim Colônia (Colônia do Marçal)',bairro:'Colônia do Marçal'}),e=>e.statusCode===422)
  assert.throws(()=>calcularEntregaLocal({...local,bairroCep:'Residencial São José Operário (Tejuco)',bairro:'São José Operário'}),e=>e.statusCode===422)
})
