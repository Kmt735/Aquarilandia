import type { UnidadeRetirada, UnidadeRetiradaId } from './unidades.js'
import type { ServicoFrete, OpcaoTransporte } from './frete.transporte.js'
// Os mesmos valores do DOMAIN status_venda (db/init/20_vendas.sql): o ?status= das listagens é conferido nesta lista
export const listaStatusVenda = [
  'aguardando_pagamento',
  'paga',
  'em_separacao',
  'enviada',
  'pronta_retirada',
  'entregue',
  'cancelamento_solicitado',
  'cancelada',
] as const

export type StatusVenda = (typeof listaStatusVenda)[number]

export type TipoEntrega = 'correios' | 'propria' | 'retirada'

// Item do body depois de validado. indice = posição no array do body, para o erro apontar o item certo
export interface ItemPedido {
  produtoId: number
  quantidade: number
  indice: number
}

// Cotação (#28): retirada ou CEP. Venda (#30): retirada ou um endereço salvo do cliente
export type EntregaCotacao = { retirada: true } | { retirada: false; cep: string; bairro?: string; servicoFreteId?: string }
export type EntregaVenda = { retirada: true; unidadeRetirada: UnidadeRetiradaId } | { retirada: false; enderecoId: number; servicoFreteId?: string }

// O body da venda já validado: itens somados, entrega e o total que a cotação mostrou (só para conferir)
export interface PedidoVenda {
  itens: ItemPedido[]
  entrega: EntregaVenda
  totalEsperado: number
}

export interface CotacaoFrete {
  servicoFrete?: ServicoFrete
  opcoesFrete?: OpcaoTransporte[]
  frete: number
  prazoDias: number
  tipoEntrega: TipoEntrega
  subtotal: number
  total: number
}

// Cópia do endereço no momento da compra (D-12); null na retirada
export interface EntregaCopiada {
  cep: string
  logradouro: string
  numero: string
  complemento: string | null
  bairro: string
  cidade: string
  uf: string
}

export interface NovaVenda {
  unidadeRetirada?: UnidadeRetirada | null
  servicoFrete?: ServicoFrete | null
  clienteId: number
  subtotal: number
  frete: number
  total: number
  tipoEntrega: TipoEntrega
  prazoEntregaDias: number
  destinatario: string
  telefone: string
  endereco: EntregaCopiada | null
  // Idempotency-Key do header e SHA-256 do pedido (21_vendas_idempotencia.sql)
  chaveIdempotencia: string
  hashRequisicao: string
}

export interface NovoItemVenda {
  produtoId: number
  nomeProduto: string
  precoUnitario: number
  quantidade: number
  subtotal: number
}

// A venda como o cliente vê: resposta do POST /api/vendas (criação e repetição) e, depois, do detalhe (#34)
export interface VendaCriada {
  unidadeRetirada?: UnidadeRetirada
  servicoFrete?: ServicoFrete
  id: number
  status: StatusVenda
  tipoEntrega: TipoEntrega
  subtotal: number
  frete: number
  total: number
  prazoEntregaDias: number
  expiraEm: Date
  criadoEm: Date
  itens: NovoItemVenda[]
  entrega: (EntregaCopiada & { destinatario: string; telefone: string }) | null
}

// repetida = a mesma Idempotency-Key já tinha criado esta venda (o controller manda Idempotent-Replayed: true)
export interface ResultadoCriacaoVenda {
  venda: VendaCriada
  repetida: boolean
}

// ---------- Compras do cliente (#33, #34, #37) ----------

export interface FiltroVendas {
  status: StatusVenda | null
  pagina: number
  limite: number
}

// Linha da listagem como sai do banco: o resumo é montado no service
export interface LinhaResumoVenda {
  id: number
  status: StatusVenda
  total: number
  tipoEntrega: TipoEntrega
  quantidadeItens: number
  primeiroItem: string | null
  criadoEm: Date
}

// Item de GET /api/clientes/me/vendas e de GET /api/clientes/:id/vendas
export interface ResumoVenda {
  id: number
  status: StatusVenda
  total: number
  tipoEntrega: TipoEntrega
  quantidadeItens: number
  // 'Filtro X' ou 'Filtro X e mais 2 itens'; null só numa venda sem itens (não acontece pela API)
  resumo: string | null
  criadoEm: Date
}

export interface PaginaVendas {
  dados: ResumoVenda[]
  total: number
  pagina: number
  limite: number
}

// ---------- Admin de vendas (#39, #40) ----------

export const listaTiposEntrega = ['correios', 'propria', 'retirada'] as const

// ?clienteId, ?status, ?tipoEntrega, ?de, ?ate (AAAA-MM-DD, no fuso da loja), ?problemaPagamento e a paginação
export interface FiltrosVendaAdmin {
  clienteId: number | null
  status: StatusVenda | null
  tipoEntrega: TipoEntrega | null
  de: string | null
  ate: string | null
  problemaPagamento: boolean
  pagina: number
  limite: number
}

export interface ResumoVendaAdmin {
  id: number
  status: StatusVenda
  tipoEntrega: TipoEntrega
  total: number
  clienteNome: string
  quantidadeItens: number
  criadoEm: Date
}

export interface PaginaVendasAdmin {
  dados: ResumoVendaAdmin[]
  total: number
  pagina: number
  limite: number
}

// Todos os pagamentos da venda, para o admin. cobrancaInicio = o começo do id da cobrança (para achar no painel da
// AbacatePay), NUNCA o id inteiro
export interface PagamentoAdmin {
  id: number
  status: StatusPagamento
  metodo: string | null
  valor: number
  cobrancaInicio: string | null
  estornoSolicitadoEm: Date | null
  estornoTentativas: number
  estornoUltimoErro: string | null
  statusDetalhe: string | null
  criadoEm: Date
}

export interface ClienteDaVenda {
  id: number
  nome: string
  email: string | null
  telefone: string | null
}

// GET /api/vendas/:id (#40): o detalhe do cliente mais a conta e todos os pagamentos
export interface DetalheVendaAdmin extends DetalheVenda {
  cliente: ClienteDaVenda
  pagamentos: PagamentoAdmin[]
}

// GET /api/vendas/:id/historico: com a autoria (origem, quem e a observação), que o cliente não vê
export interface EtapaHistoricoAdmin {
  statusAnterior: StatusVenda | null
  status: StatusVenda
  origem: 'cliente' | 'admin' | 'sistema' | 'gateway'
  alteradoPor: { id: number; nome: string } | null
  observacao: string | null
  data: Date
}

// Os mesmos valores do CHECK de pagamentos.status (db/init/20_vendas.sql)
export type StatusPagamento = 'pendente' | 'aprovado' | 'recusado' | 'estornado' | 'cancelado' | 'em_disputa'

// Linha de pagamentos lida para o detalhe (pagamentoRepository.listarPorVenda). Só estas colunas saem do banco:
// nenhum id do gateway, código Pix, valor, status_detalhe ou erro de estorno. O id serve só para desempatar a ordem
// e o estornoSolicitadoEm só para a escolha do pagamento (#48); nenhum dos dois vai para a resposta
export interface LinhaPagamento {
  id: number
  status: StatusPagamento
  metodo: string | null
  criadoEm: Date
  estornoSolicitadoEm: Date | null
}

// O pagamento como o escolherPagamento devolve (sem a mensagem, que depende também do status da venda)
export interface PagamentoEscolhido {
  status: StatusPagamento
  metodo: string | null
  criadoEm: Date
}

// O pagamento no detalhe da compra: o escolhido mais a mensagem para o cliente (#48)
export interface PagamentoDaVenda extends PagamentoEscolhido {
  mensagem: string
}

// Resposta do POST /api/vendas/:id/pagamentos (#44). O código Pix e a imagem só existem nesta resposta: não são
// gravados no banco (pedir de novo com o mesmo pagamento devolve a mesma cobrança)
export interface PixGerado {
  pagamentoId: number
  codigoPix: string
  qrCodeImagem: string
  expiraEm: Date
}

// Venda travada para gerar o Pix: podePagar = expira_em pelo menos 60 s no futuro (relógio do banco)
export interface VendaParaPix {
  status: StatusVenda
  total: number
  expiraEm: Date
  podePagar: boolean
}

// Venda vencida para a tarefa de expiração. vencidaHaMaisDeUmaHora decide se um gateway fora do ar ainda adia o
// cancelamento (PASSO 6 do Lote 11)
export interface VendaVencida {
  id: number
  vencidaHaMaisDeUmaHora: boolean
}

// Histórico como o cliente vê: sem origem nem alterado_por_id (quem mudou é dado interno da loja)
export interface EtapaHistorico {
  status: StatusVenda
  data: Date
}

// Resposta de GET /api/clientes/me/vendas/:id: a venda completa da criação mais o acompanhamento
export interface DetalheVenda extends VendaCriada {
  codigoRastreio: string | null
  historico: EtapaHistorico[]
  pagamento: PagamentoDaVenda | null
}
