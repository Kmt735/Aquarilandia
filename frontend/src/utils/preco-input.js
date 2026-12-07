// Digitação monetária em centavos: 100 -> 1,00; 123456 -> 1.234,56.
// A formatação usa texto para não arredondar valores durante a edição.
export function mascararPreco(valor) {
  const digitos = String(valor ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (!digitos) return ''
  const preenchido = digitos.padStart(3, '0')
  const reais = preenchido.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${reais},${preenchido.slice(-2)}`
}

export function precoParaCentavos(valor) {
  const texto = String(valor ?? '')
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+),\d{2}$/.test(texto)) return NaN
  const centavos = Number(texto.replace(/[.,]/g, ''))
  return Number.isSafeInteger(centavos) && centavos <= 2147483647 ? centavos : NaN
}
