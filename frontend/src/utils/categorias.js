// O endereço público usa o nome comercial; o identificador da ficha/API permanece estável.
const TRATAMENTO = new Set(['tratamento', 'condicionadores', 'condicionadores e medicamentos'])
const ehTratamento = (valor) => typeof valor === 'string' && TRATAMENTO.has(valor.trim().toLowerCase())

export const categoriaNaUrl = (valor) => ehTratamento(valor) ? 'tratamento' : valor
export const categoriaNaApi = (valor) => ehTratamento(valor) ? 'condicionadores' : valor
