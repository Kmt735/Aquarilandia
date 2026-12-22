import { AppError } from '../../utils/AppError.js'

export const unidadesRetirada = {
  centro: { id: 'centro', nome: 'Aquarilândia Centro', endereco: 'Rua Antônio Rocha, 27 – Centro – São João del-Rei/MG' },
} as const
// Novas compras são retiradas somente no Centro. Snapshots antigos permanecem no pedido.
export const unidadesRetiradaDisponiveis = ['centro'] as const
export type UnidadeRetirada = { id: 'centro' | 'matosinhos'; nome: string; endereco: string }
export type UnidadeRetiradaId = keyof typeof unidadesRetirada
export function lerUnidade(valor: unknown): UnidadeRetiradaId {
  if (typeof valor !== 'string' || !unidadesRetiradaDisponiveis.some((id) => id === valor)) {
    throw new AppError('Dados inválidos', 422, { unidadeRetirada: 'A retirada de compras online é realizada somente na unidade Centro.' })
  }
  return valor as UnidadeRetiradaId
}
