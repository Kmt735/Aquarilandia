import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mascararPreco, precoParaCentavos } from '../src/utils/preco-input.js'

test('digitação em centavos e colagem de reais mantêm o valor exato enviado à API', () => {
  for (const [entrada, exibido, centavos] of [
    ['1', '0,01', 1], ['10', '0,10', 10], ['100', '1,00', 100],
    ['2990', '29,90', 2990], ['R$ 1.234,56', '1.234,56', 123456],
    ['000100', '1,00', 100], ['0', '0,00', 0],
  ]) {
    assert.equal(mascararPreco(entrada), exibido)
    assert.equal(precoParaCentavos(exibido), centavos)
  }
})

test('preços existentes abrem e salvam sem arredondamento, inclusive no limite do banco', () => {
  for (const centavos of [0, 1, 29, 100, 2990, 123456, 2147483647]) {
    assert.equal(precoParaCentavos(mascararPreco(centavos)), centavos)
  }
  assert.equal(mascararPreco(2147483647), '21.474.836,47')
})

test('campo vazio e preço acima do limite não viram zero nem um preço menor', () => {
  assert.equal(mascararPreco(''), '')
  assert.ok(Number.isNaN(precoParaCentavos('')))
  assert.ok(Number.isNaN(precoParaCentavos(mascararPreco('2147483648'))))
  assert.ok(Number.isNaN(precoParaCentavos(mascararPreco('99999999999999999999'))))
})

test('conversão recusa formato incorreto, negativos e casas decimais extras', () => {
  for (const valor of ['-1,00', '1.23,45', '1,001', 'NaN', 'Infinity', '1e3', 'R$ 1,00']) {
    assert.ok(Number.isNaN(precoParaCentavos(valor)), valor)
  }
})
