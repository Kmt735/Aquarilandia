import { AppError } from '../../utils/AppError.js'
import type { OpcaoTransporte } from './frete.transporte.js'

// Tabela Aquarilândia Centro enviada pela loja em 16/12/2026, por pedido e em centavos.
// Água Limpa, São Pedro e localidades sem cotação dependem de confirmação da loja.
// Esta tabela altera somente os preços locais; retirada e postagem seguem suas configurações próprias.
export const tarifasLocais = [
  ['Centro', 700], ['Matosinhos', 700], ['Fábricas', 700], ['Bonfim', 800],
  ['Tijuco', 800], ['Senhor dos Montes', 700], ['Colônia do Marçal', 1500],
  ['São Judas Tadeu', 700], ['Alto das Mercês', 700], ['Águas Férreas', 1000],
  ['Água Geral', 1000], ['Araçá', 700], ['Barro Preto', 1000],
  ['Bela Vista', 700], ['Bom Pastor', 800], ['Caiçaras', 1300], ['Cidade Nova', 900],
  ['Cidade Verde', 800], ['COHAB', 1200], ['Colinas Del Rey', 800],
  ['Colônia do Giarola', 1800], ['Dom Bosco', 700], ['Guarda-Mor', 800],
  ['Jardim América', 800], ['Jardim Colônia', 1400], ['Jardim Montese', 1200],
  ['Jardim Paulo Campos', 700], ['Lava-Pés', 700], ['Lombão', 900],
  ['Nossa Senhora da Conceição', 1800], ['Parque Real', 800],
  ['Parque São João del-Rei', 1100], ['Pio XII', 1100], ['Portal Vila Rica', 1500],
  ['Rainha da Paz', 900], ['Recreio das Alterosas', 900],
  ['Residencial Dom Lucas Moreira Neves', 1200], ['Residencial Girassol', 1300],
  ['Residencial Jardim Aeroporto', 1400], ['Residencial Lenheiro', 1000],
  ['Residencial Maquiné', 1300], ['Residencial São José Operário', 1000],
  ['Rio Acima', 1200], ['São Caetano', 1300], ['São Francisco', 1300],
  ['São Geraldo', 800], ['São José Operário', 900],
  ['Segredo', 700], ['Solar da Serra', 1500], ['Vila Belizário', 800],
  ['Vila Brasil', 1100], ['Vila do Carmo', 1000], ['Vila Jardim São José', 1200],
  ['Vila Jesus Silva', 800], ['Vila João Lombard', 800], ['Vila Marchetti', 800],
  ['Vila Maria', 800], ['Vila Militar', 800], ['Vila Santa Terezinha', 800],
  ['Vila Santo Antônio', 800], ['Vila São Bento', 1000], ['Vila São Paulo', 800],
  ['Vila São Vicente', 1200], ['Cidade Universitária', 800], ['Novo Horizonte', 1300],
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
