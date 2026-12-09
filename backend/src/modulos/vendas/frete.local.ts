import { AppError } from '../../utils/AppError.js'
import type { OpcaoTransporte } from './frete.transporte.js'

// Tarifas aprovadas pela loja em 09/12/2026, por pedido e em centavos.
// Distritos/zona rural sem tarifa nesta lista dependem de confirmação da loja.
export const tarifasLocais = [
  ['Centro', 800], ['Matosinhos', 700], ['Fábricas', 700], ['Bonfim', 800],
  ['Tijuco', 1200], ['Senhor dos Montes', 800], ['Colônia do Marçal', 1200],
  ['São Judas Tadeu', 700], ['Alto das Mercês', 1000], ['Águas Férreas', 1300],
  ['Água Geral', 1300], ['Água Limpa', 1200], ['Araçá', 700], ['Barro Preto', 1300],
  ['Bela Vista', 700], ['Bom Pastor', 700], ['Caiçaras', 700], ['Cidade Nova', 700],
  ['Cidade Verde', 700], ['COHAB', 1000], ['Colinas Del Rey', 1000],
  ['Colônia do Giarola', 1500], ['Dom Bosco', 700], ['Guarda-Mor', 1100],
  ['Jardim América', 800], ['Jardim Colônia', 1000], ['Jardim Montese', 1400],
  ['Jardim Paulo Campos', 700], ['Lava-Pés', 800], ['Lombão', 700],
  ['Nossa Senhora da Conceição', 1300], ['Parque Real', 1000],
  ['Parque São João del-Rei', 1000], ['Pio XII', 700], ['Portal Vila Rica', 1200],
  ['Rainha da Paz', 700], ['Recreio das Alterosas', 1000],
  ['Residencial Dom Lucas Moreira Neves', 1400], ['Residencial Girassol', 1200],
  ['Residencial Jardim Aeroporto', 1300], ['Residencial Lenheiro', 1400],
  ['Residencial Maquiné', 900], ['Residencial São José Operário', 1200],
  ['Rio Acima', 1100], ['São Caetano', 1000], ['São Francisco', 1000],
  ['São Geraldo', 700], ['São José Operário', 1300], ['São Pedro', 1300],
  ['Segredo', 800], ['Solar da Serra', 1300], ['Vila Belizário', 800],
  ['Vila Brasil', 1100], ['Vila do Carmo', 900], ['Vila Jardim São José', 1500],
  ['Vila Jesus Silva', 800], ['Vila João Lombard', 800], ['Vila Marchetti', 800],
  ['Vila Maria', 1000], ['Vila Militar', 800], ['Vila Santa Terezinha', 700],
  ['Vila Santo Antônio', 700], ['Vila São Bento', 1300], ['Vila São Paulo', 800],
  ['Vila São Vicente', 900], ['Cidade Universitária', 1300], ['Novo Horizonte', 1000],
  ['Vista da Serra', 1300],
] as const

export function normalizarBairro(valor: string): string {
  const chave = valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/^bairro /, '')
  return chave === 'matozinhos' ? 'matosinhos' : chave === 'tejuco' ? 'tijuco' : chave
}
const tabela = new Map(tarifasLocais.map(([nome, valor]) => [normalizarBairro(nome), { nome, valor }]))

export function calcularEntregaLocal(destino: { municipioIbge?: string; bairroCep?: string; bairro?: string }): OpcaoTransporte {
  if (destino.municipioIbge !== '3162500') throw new AppError('A entrega própria atende somente São João del-Rei/MG.', 422)
  const doCep = normalizarBairro(destino.bairroCep ?? '')
  const informado = normalizarBairro(destino.bairro ?? '')
  if (doCep && informado && doCep !== informado) {
    throw new AppError('O bairro informado não corresponde ao bairro do CEP. Confira o endereço antes de continuar.', 422, { bairro: 'Confira o bairro e o CEP do endereço.' })
  }
  const bairro = tabela.get(doCep || informado)
  if (!bairro) throw new AppError('Não há tarifa cadastrada para este bairro ou localidade. Consulte a loja ou escolha retirada em Matosinhos.', 422, { bairro: 'Informe um bairro atendido no endereço de entrega.' })
  return {
    frete: bairro.valor, prazoDias: 2, tipoEntrega: 'propria',
    servicoFrete: { id: 'entrega-local', nome: `Entrega própria — ${bairro.nome}`, transportadora: 'Aquarilândia', rastreioCorreios: false },
  }
}
