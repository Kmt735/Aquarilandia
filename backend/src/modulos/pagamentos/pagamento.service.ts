import { AppError } from '../../utils/AppError.js'
import type { PoolClient } from 'pg'
import { comTransacao } from '../../utils/transacao.js'
import type { Queryable } from '../../utils/transacao.js'
import { clienteRepository } from '../clientes/cliente.repository.js'
import { estoqueService } from '../estoque/estoque.service.js'
import { vendaRepository } from '../vendas/venda.repository.js'
import { podeTransicionar } from '../vendas/venda.transicoes.js'
import { notificarMudancaStatus } from '../vendas/vendaNotificacoes.js'
import type { LinhaPagamento, PagamentoAdmin, PixGerado, StatusVenda } from '../vendas/venda.types.js'
import { gatewayCartao, CheckoutRecusado, gatewayPix, simulacaoPixPermitida, simuladorPix } from './gateway.js'
import type { ConsultaCobranca } from './gateway.js'
import { detalheIndevido, pagamentoRepository } from './pagamento.repository.js'
import type { PagamentoDaCobranca, PagamentoTravado } from './pagamento.repository.js'

// Pagamento Pix (Lote 11): #44 gerar o Pix, #46/#47 processar o webhook, a rede de proteção (reconsulta) e a
// devolução de pagamento indevido (parte mínima da #49).
//
// Regras que valem para o arquivo todo:
//   * O gateway é chamado SEMPRE pelo objeto gatewayPix (gateway.ts explica por quê) e NUNCA dentro de comTransacao:
//     uma chamada de rede de até 5 s não pode segurar trava de venda nem conexão do pool.
//   * Quem decide se um pagamento existe, quanto vale e em que status está é a CONSULTA ao gateway, nunca o corpo do
//     webhook (que só traz o id do evento e o id da cobrança).
//   * Ordem das travas, a mesma em todo o sistema (sem deadlock):
//       #44:        cliente → venda → (pagamento)
//       webhook:              venda → pagamento
//       expiração:            venda → (itens e produtos, no estornarVenda do Dev 2)
//     Ninguém trava o pagamento e depois a venda, então duas transações nunca esperam uma pela outra em círculo.
//     As escritas fora de transação (gravar a cobrança, reservar a reconsulta, marcar o estorno) são um UPDATE só,
//     que trava uma linha de pagamentos e termina sem esperar por mais nada.
//   * Nos logs, só ids NOSSOS (pagamento, venda, evento) e códigos curtos: nunca o id da cobrança, o código Pix,
//     o token nem dado do cliente.

const nomeGateway = 'abacatepay'
const msgIndisponivel = 'Não foi possível falar com o pagamento agora. Tente de novo em instantes.'
const msgNaoPodePagar = 'Esta compra não pode mais ser paga.'
const motivoEstorno = 'Pagamento recebido para compra já cancelada ou paga.'
// O CHECK de pagamentos.estorno_tentativas vai até 5 (D-22); depois disso o admin resolve (tela no Lote 12)
const maxTentativasEstorno = 5
// A marca do pagamento indevido (detalheIndevido, no status_detalhe) separa o pagamento em dobro (ou o de venda já
// cancelada) do pagamento que confirmou a venda. Só o que confirmou a venda conclui o cancelamento dela quando é
// estornado (Lote 12)
// Menos de 60 s até vencer: o Pix não daria tempo de pagar (e a AbacatePay exige expiresIn >= 60)
const folgaMinimaMs = 60 * 1000

export type ResultadoCobranca =
  | 'confirmado' // a venda virou paga
  | 'devolucao' // pagamento aprovado de venda cancelada ou já paga: estorno pedido
  | 'atualizado' // estado financeiro atualizado; estorno também pode concluir o cancelamento
  | 'sem_mudanca'
  | 'valor_divergente'
  | 'desconhecida' // nenhuma cobrança nossa com esse id

export type ResultadoEstorno = 'estornado' | 'falhou' | 'esgotado' | 'nada'

// Código curto para o log e para eventos_webhook.ultimo_erro: o SQLSTATE do PostgreSQL, GATEWAY_INDISPONIVEL para o
// 502 do gateway ou ERRO_INESPERADO. Nunca a mensagem crua, que pode trazer dados da linha ou da resposta
export function codigoDoErro(err: unknown): string {
  if (err instanceof AppError) return err.statusCode === 502 ? 'GATEWAY_INDISPONIVEL' : `HTTP_${err.statusCode}`
  if (typeof err === 'object' && err !== null) {
    const { code } = err as { code?: unknown }
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code
  }
  return 'ERRO_INESPERADO'
}

// 23505 no uq_pagamentos_gateway_cobranca: a cobrança já pertence a OUTRO pagamento
function cobrancaDeOutroPagamento(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const { code, constraint } = err as { code?: unknown; constraint?: unknown }
  return code === '23505' && constraint === 'uq_pagamentos_gateway_cobranca'
}

// ---------- #44 gerar o Pix ----------

async function gerarPix(clienteId: number, vendaId: number): Promise<PixGerado> {
  // A) Numa transação curta, sem rede: reserva o pagamento (reaproveita o pendente ou cria um novo)
  const reserva = await comTransacao(async (client) => {
    // Regra de ouro 8: a trava do cliente vem PRIMEIRO, como no POST /api/vendas
    if (!(await clienteRepository.travarParaAlteracao(clienteId, client))) {
      throw new AppError('Faça login para continuar.', 401)
    }
    // Por id E cliente_id: a venda de outro cliente cai no mesmo 404 da inexistente
    const venda = await vendaRepository.travarDoCliente(vendaId, clienteId, client)
    if (!venda) throw new AppError('Compra não encontrada.', 404)
    if (venda.status !== 'aguardando_pagamento' || !venda.podePagar) throw new AppError(msgNaoPodePagar, 409)

    // A trava da venda faz dois pedidos ao mesmo tempo passarem um de cada vez: o segundo já acha o pendente do
    // primeiro. Depois de um 'recusado' ou 'cancelado' não há pendente, e nasce um pagamento novo
    const pendente = await pagamentoRepository.buscarPendente(vendaId, client)
    if (pendente) return { pagamentoId: pendente.id, valor: pendente.valor, expiraEm: venda.expiraEm }
    const pagamentoId = await pagamentoRepository.inserirPendente(vendaId, venda.total, nomeGateway, client)
    return { pagamentoId, valor: venda.total, expiraEm: venda.expiraEm }
  })
  const { pagamentoId, valor, expiraEm } = reserva

  // O banco conferiu os 60 s com o relógio dele; o gateway confere com o deste processo. Confere de novo aqui para
  // a diferença entre os dois relógios (ou a espera na trava) virar o mesmo 409, e não um erro 500 no gateway
  if (expiraEm.getTime() - Date.now() < folgaMinimaMs) throw new AppError(msgNaoPodePagar, 409)

  // B) Fora da transação. A AbacatePay é idempotente pelo externalId 'pagamento-<id>': o mesmo pagamentoId devolve
  // a MESMA cobrança e o mesmo código. Falhou (502)? O pagamento fica pendente sem cobrança, e o próximo pedido
  // reaproveita o mesmo id, então nunca nascem duas cobranças para o mesmo pagamento
  const cobranca = await gatewayPix.criarCobrancaPix({ pagamentoId, vendaId, valor, expiraEm })

  // C) Grava a cobrança só se o pagamento ainda não tem uma (ou já tem esta). Nunca sobrescreve
  let gravou: boolean
  try {
    gravou = await pagamentoRepository.gravarCobranca(pagamentoId, cobranca.cobrancaId)
  } catch (err) {
    if (!cobrancaDeOutroPagamento(err)) throw err
    gravou = false
  }
  if (!gravou) {
    console.error(`[pagamento] pagamento ${pagamentoId}: o gateway devolveu uma cobrança diferente da gravada`)
    throw new AppError(msgIndisponivel, 502)
  }

  // Reaproveitou um pagamento cuja cobrança já não está aberta (paga, expirada ou cancelada no painel): atualiza o
  // banco pela consulta e não devolve um código que não vale mais. Se ela foi cancelada, o pagamento vira
  // 'cancelado' e o próximo pedido cria um pagamento (e uma cobrança) novos
  if (cobranca.status !== 'pendente') {
    try {
      await processarCobranca(cobranca.cobrancaId)
    } catch (err) {
      console.error(`[pagamento] pagamento ${pagamentoId}: reconsulta falhou (${codigoDoErro(err)})`)
    }
    if (cobranca.status === 'aprovado') throw new AppError(msgNaoPodePagar, 409)
    throw new AppError(msgIndisponivel, 502)
  }

  // O código Pix NÃO é gravado: só existe nesta resposta (e numa nova chamada com o mesmo pagamentoId)
  return { pagamentoId, codigoPix: cobranca.codigoPix, qrCodeImagem: cobranca.qrCodeImagem, expiraEm: cobranca.expiraEm }
}

// Cartão: a AbacatePay recebe os dados na página hospedada. O servidor trabalha só com a referência.
async function gerarCartao(clienteId: number, vendaId: number) {
  const reserva = await comTransacao(async (client) => {
    if (!(await clienteRepository.travarParaAlteracao(clienteId, client))) throw new AppError('Faça login para continuar.', 401)
    const venda = await vendaRepository.travarDoCliente(vendaId, clienteId, client)
    if (!venda) throw new AppError('Compra não encontrada.', 404)
    if (venda.status !== 'aguardando_pagamento' || !venda.podePagar) throw new AppError(msgNaoPodePagar, 409)
    if (venda.total < 100) throw new AppError('O valor mínimo para pagar com cartão é R$ 1,00.', 422)
    const pendente = await pagamentoRepository.buscarPendente(vendaId, client, 'cartao')
    const pagamentoId = pendente?.id ?? await pagamentoRepository.inserirPendente(vendaId, venda.total, nomeGateway, client, 'cartao')
    const referencia = await pagamentoRepository.referenciaCheckout(pagamentoId, client)
    return { pagamentoId, vendaId, valor: pendente?.valor ?? venda.total, referencia, expiraEm: venda.expiraEm }
  })
  if (reserva.expiraEm.getTime() - Date.now() < folgaMinimaMs) throw new AppError(msgNaoPodePagar, 409)
  let checkout = await gatewayCartao.recuperarCheckout(reserva.referencia)
  if (!checkout) {
    await gatewayCartao.prepararProdutoCheckout(reserva)
    if (!await pagamentoRepository.reservarEnvioCheckout(reserva.pagamentoId)) {
      throw new AppError('Estamos verificando a criação do pagamento com cartão. Aguarde alguns instantes e tente novamente.', 409)
    }
    try { checkout = await gatewayCartao.criarCheckout(reserva) }
    catch (err) {
      if (err instanceof CheckoutRecusado) await pagamentoRepository.liberarEnvioCheckout(reserva.pagamentoId)
      throw err
    }
  }
  if (checkout.valor !== reserva.valor || checkout.externalId !== reserva.referencia) throw new AppError(msgIndisponivel, 502)
  let gravou = false
  try { gravou = await pagamentoRepository.gravarCobranca(reserva.pagamentoId, checkout.cobrancaId) }
  catch (err) { if (!cobrancaDeOutroPagamento(err)) throw err }
  if (!gravou) throw new AppError(msgIndisponivel, 502)
  if (checkout.status !== 'pendente') {
    await processarCobranca(checkout.cobrancaId)
    throw new AppError(checkout.status === 'aprovado' ? msgNaoPodePagar : 'Este pagamento não está mais disponível. Tente novamente.', 409)
  }
  return { pagamentoId: reserva.pagamentoId, metodo: 'cartao', url: checkout.url, expiraEm: reserva.expiraEm }
}

// ---------- #46/#47 processar a cobrança (webhook e rede de proteção) ----------

// O pagamento da cobrança no NOSSO banco. Se não acha, aceita um único caso: a etapa C do #44 não chegou a gravar a
// cobrança. A consulta (autenticada, feita por nós) traz o pagamentoId e o vendaId do metadata; só vale se esse
// pagamento existe SEM cobrança, é da mesma venda e tem o mesmo valor
async function acharPagamento(cobrancaId: string, consulta: ConsultaCobranca): Promise<PagamentoDaCobranca | null> {
  const gravado = await pagamentoRepository.buscarPorCobranca(cobrancaId)
  if (gravado) return gravado
  if (consulta.pagamentoId === null || consulta.vendaId === null) return null
  return pagamentoRepository.vincularCobranca(consulta.pagamentoId, consulta.vendaId, consulta.valor, cobrancaId)
}

// Aplica a consulta ao pagamento e à venda, já travados (venda → pagamento), dentro da transação de quem chama
async function aplicarConsulta(
  consulta: ConsultaCobranca,
  vendaId: number,
  statusVenda: StatusVenda,
  pagamento: PagamentoTravado,
  client: Queryable,
): Promise<ResultadoCobranca> {
  const { id } = pagamento
  if ((consulta.status === 'aprovado' || consulta.status === 'estornado') && consulta.valor !== pagamento.valor) {
    // Não apagar a classificação que impede um estorno de cobrança excedente de cancelar a compra válida.
    if (pagamento.statusDetalhe !== detalheIndevido && pagamento.statusDetalhe !== 'estorno manual') {
      await pagamentoRepository.marcarDetalhe(id, 'valor divergente', client)
    }
    console.error(`[pagamento] pagamento ${id}: valor divergente`)
    return 'valor_divergente'
  }
  switch (consulta.status) {
    case 'aprovado': {
      // Já aprovado (outro aviso da mesma cobrança, ou a reconsulta chegou antes): nada a fazer
      if (pagamento.status === 'aprovado') return 'sem_mudanca'
      if (pagamento.status === 'estornado') return 'sem_mudanca'
      // A disputa pode ser ganha. Esta é uma consulta autenticada ao estado atual, não o status do evento.
      if (pagamento.status === 'em_disputa' && statusVenda !== 'aguardando_pagamento') {
        await pagamentoRepository.mudarStatus(id, ['em_disputa'], 'aprovado', client)
        if (statusVenda === 'cancelada' && !pagamento.estornoSolicitadoEm) {
          await pagamentoRepository.marcarAprovado(id, consulta.cobrancaId, detalheIndevido, client)
          return 'devolucao'
        }
        return pagamento.estornoSolicitadoEm ? 'devolucao' : 'atualizado'
      }

      // A venda ainda espera o pagamento, mesmo vencida (se a tarefa ainda não a cancelou, o cliente pagou a tempo)
      if (statusVenda === 'aguardando_pagamento') {
        if (!podeTransicionar('aguardando_pagamento', 'paga', 'gateway')) {
          throw new Error('Transição aguardando_pagamento → paga proibida para o gateway.')
        }
        await pagamentoRepository.marcarAprovado(id, consulta.cobrancaId, null, client)
        const pagou = await vendaRepository.mudarStatus(vendaId, 'aguardando_pagamento', 'paga', {
          ator: 'gateway',
          clienteId: null,
        }, client)
        // A venda está travada desde a leitura do status: não tem como ter mudado
        if (!pagou) throw new Error('A venda travada mudou de status.')
        return 'confirmado'
      }

      // Venda cancelada, ou já paga por OUTRO pagamento (este ainda não estava aprovado): o dinheiro entrou, mas não
      // tem compra para ele. Fica aprovado + estorno pedido, e a devolução é tentada depois do COMMIT. Nunca reabre a
      // venda nem mexe no estoque
      await pagamentoRepository.marcarAprovado(id, consulta.cobrancaId, detalheIndevido, client)
      console.error(`[pagamento] pagamento ${id}: recebido com a venda ${vendaId} em ${statusVenda}; devolução pedida`)
      return 'devolucao'
    }
    case 'estornado': {
      const mudou = await pagamentoRepository.mudarStatus(id, ['aprovado', 'pendente', 'em_disputa', 'cancelado', 'recusado'], 'estornado', client)
      // Estorno externo: a conclusão e eventual reposição são decididas sob os mesmos locks logo abaixo.
      if (mudou && pagamento.status === 'aprovado' && !pagamento.estornoSolicitadoEm && statusVenda !== 'cancelada') {
        console.error(`[pagamento] pagamento ${id}: estornado no gateway com a venda ${vendaId} em ${statusVenda}`)
      }
      return mudou ? 'atualizado' : 'sem_mudanca'
    }
    case 'cancelado':
    case 'recusado': {
      // Só o pendente muda; a venda continua como está (o cliente pode gerar outro Pix)
      const mudou = await pagamentoRepository.mudarStatus(id, ['pendente'], consulta.status, client)
      return mudou ? 'atualizado' : 'sem_mudanca'
    }
    case 'em_disputa': {
      const de = ['pendente', 'aprovado', 'cancelado', 'recusado'] as const
      const mudou = await pagamentoRepository.mudarStatus(id, de, 'em_disputa', client)
      if (mudou) console.error(`[pagamento] pagamento ${id}: em disputa`)
      return mudou ? 'atualizado' : 'sem_mudanca'
    }
    case 'pendente':
      return 'sem_mudanca'
  }
}

// A MESMA função para o webhook (#47), a expiração e o detalhe da compra (rede de proteção).
// Lança se a consulta ao gateway falhar (quem chama decide: o webhook responde 500 e a AbacatePay reenvia).
async function processarCobranca(cobrancaId: string): Promise<ResultadoCobranca> {
  // a) Fora de transação
  const consulta = await gatewayPix.consultarCobranca(cobrancaId)
  const resultado = await aplicarCobrancaConsultada(cobrancaId, consulta)

  // A primeira tentativa de devolução acontece depois do COMMIT. O job reprocessa falhas.
  if (resultado === 'devolucao') {
    const pagamento = await pagamentoRepository.buscarPorCobranca(cobrancaId)
    if (pagamento) {
      try {
        await tentarEstornoPendente(pagamento.id)
      } catch (err) {
        console.error(`[estorno] pagamento ${pagamento.id}: ${codigoDoErro(err)}`)
      }
    }
  }
  return resultado
}

// Só recebe a consulta autenticada do adaptador, nunca confirmação enviada pelo cliente.
async function aplicarCobrancaConsultada(cobrancaId: string, consulta: ConsultaCobranca): Promise<ResultadoCobranca> {
  if (consulta.cobrancaId !== cobrancaId) throw new AppError(msgIndisponivel, 502)

  // b) Cobrança que não é nossa: registra e para (o evento fica processado, para não ser reenviado para sempre)
  const pagamento = await acharPagamento(cobrancaId, consulta)
  if (!pagamento) {
    console.error('[pagamento] cobrança desconhecida')
    return 'desconhecida'
  }

  // c) Trava NESTA ORDEM: a venda e depois o pagamento. É a mesma ordem do #44 (cliente → venda) e da expiração
  // (venda). Releia também os vínculos depois de esperar pelas travas.
  const { resultado, cancelou } = await comTransacao(async (client) => {
    const statusVenda = await vendaRepository.travarParaPagamento(pagamento.vendaId, client)
    const travado = await pagamentoRepository.travar(pagamento.id, client)
    if (!statusVenda || !travado) throw new Error('Venda ou pagamento não encontrado durante o processamento.')
    if (travado.vendaId !== pagamento.vendaId || travado.cobrancaId !== cobrancaId) {
      throw new Error('Vínculo do pagamento mudou durante o processamento.')
    }
    const resultado = await aplicarConsulta(consulta, pagamento.vendaId, statusVenda, travado, client)
    const atualizado = consulta.status === 'estornado' && resultado !== 'valor_divergente'
      ? await pagamentoRepository.travar(pagamento.id, client) : null
    const cancelou = atualizado !== null
      && await concluirCancelamentoComEstoque(pagamento.vendaId, statusVenda, atualizado, client)
    return { resultado, cancelou }
  })

  // Depois do COMMIT: o e-mail de pagamento confirmado (webhook, expiração ou detalhe da compra)
  if (resultado === 'confirmado') notificarMudancaStatus(pagamento.vendaId, 'paga')
  if (cancelou) notificarMudancaStatus(pagamento.vendaId, 'cancelada')
  return resultado
}

// Webhook (#46): o aviso já passou pelo verificarWebhook e o controller já conferiu o formato dos dois ids.
// O payload gravado é SÓ { cobrancaId }: o corpo do aviso traz nome, e-mail e CPF mascarado do pagador, e nada
// disso é gravado. Lança (o controller responde 500) quando a falha é nossa ou do gateway, para a AbacatePay reenviar
async function processarAviso(eventoId: string, tipo: string, cobrancaId: string): Promise<void> {
  let evento = await pagamentoRepository.inserirEvento(eventoId, tipo, { cobrancaId })
  let cobranca = cobrancaId
  if (evento === null) {
    // O mesmo aviso de novo: já processado → para; ainda não (falhou antes) → reprocessa com a cobrança gravada
    const existente = await pagamentoRepository.buscarEvento(eventoId)
    if (!existente) throw new Error('Evento do webhook sumiu depois do conflito.')
    if (existente.processadoEm) return
    evento = existente.id
    cobranca = existente.cobrancaId ?? cobrancaId
  }

  try {
    await processarCobranca(cobranca)
  } catch (err) {
    const codigo = codigoDoErro(err)
    console.error(`[webhook] evento ${evento}: falhou (${codigo})`)
    try {
      await pagamentoRepository.registrarFalhaEvento(evento, codigo)
    } catch (erroRegistro) {
      console.error(`[webhook] evento ${evento}: falha ao registrar a tentativa (${codigoDoErro(erroRegistro)})`)
    }
    // Erro sem dados: o errorHandler responde o 500 genérico
    throw new Error('Falha ao processar o aviso do gateway.')
  }
  await pagamentoRepository.marcarEventoProcessado(evento)
}

// ---------- devolução de pagamento indevido (#49, parte mínima) ----------

// 409 do estornarVenda (Dev 2) para venda sem baixa (dado inconsistente, ex.: inserida à mão): o dinheiro já voltou e
// não havia estoque baixado para devolver, então o cancelamento fica (o mesmo tratamento da expiração)
function semBaixaDeEstoque(err: unknown): boolean {
  return err instanceof AppError && err.statusCode === 409 && err.message === 'Venda sem baixa original de estoque'
}

// Conclusão compartilhada por resposta direta e reconsulta/webhook. Quem chama já confirmou financeiramente,
// travou venda → pagamento e gravou o estado financeiro no MESMO client. Não abre/comita outra transação.
async function concluirCancelamentoComEstoque(
  vendaId: number, statusVenda: StatusVenda, pagamento: PagamentoTravado, client: PoolClient,
): Promise<boolean> {
  if (pagamento.vendaId !== vendaId || pagamento.status !== 'estornado'
    || pagamento.statusDetalhe === detalheIndevido || pagamento.statusDetalhe === 'estorno manual') {
    return false
  }
  if (!['aguardando_pagamento', 'paga', 'em_separacao', 'pronta_retirada', 'cancelamento_solicitado'].includes(statusVenda)) {
    return false // Mercadoria já enviada/entregue exige tratamento de devolução física, sem repor estoque aqui.
  }
  let atual = statusVenda
  if (['paga', 'em_separacao', 'pronta_retirada'].includes(atual)) {
    await vendaRepository.mudarStatus(vendaId, atual, 'cancelamento_solicitado', {
      ator: 'sistema', clienteId: null, observacao: 'Estorno confirmado no gateway.',
    }, client)
    atual = 'cancelamento_solicitado'
  }
  if (!pagamento.estornoSolicitadoEm) await pagamentoRepository.pedirEstorno(pagamento.id, client)
  if (!podeTransicionar(atual, 'cancelada', 'sistema')) throw new Error('Transição de estorno proibida.')
  const cancelou = await vendaRepository.mudarStatus(vendaId, atual, 'cancelada', {
    ator: 'sistema', clienteId: null, observacao: 'Pagamento devolvido.',
  }, client)
  if (!cancelou) throw new Error('A venda travada mudou de status.')
  try {
    await estoqueService.estornarVenda(vendaId, client)
  } catch (err) {
    if (!semBaixaDeEstoque(err)) throw err
    console.error(`[cancelamento] venda ${vendaId} sem baixa de estoque`)
  }
  return true
}

async function concluirEstorno(vendaId: number, pagamentoId: number, cobrancaId: string): Promise<boolean> {
  return comTransacao(async (client) => {
    const statusVenda = await vendaRepository.travarParaPagamento(vendaId, client)
    const travado = await pagamentoRepository.travar(pagamentoId, client)
    // Outra chamada (o cancelamento e a tarefa ao mesmo tempo) já concluiu: nada a fazer
    if (!statusVenda || !travado || travado.vendaId !== vendaId || travado.cobrancaId !== cobrancaId
      || !['aprovado', 'estornado'].includes(travado.status) || !travado.estornoSolicitadoEm) return false
    if (travado.status === 'aprovado') await pagamentoRepository.marcarEstornado(pagamentoId, client)
    return concluirCancelamentoComEstoque(vendaId, statusVenda, { ...travado, status: 'estornado' }, client)
  })
}

// Coalesce chamadas simultâneas neste processo; a idempotência local continua nos locks/estado/ledger do banco.
// Não é lease distribuído nem substitui a reconciliação financeira após reinício.
const estornosEmCurso = new Map<number, Promise<ResultadoEstorno>>()
async function tentarEstornoPendente(pagamentoId: number): Promise<ResultadoEstorno> {
  const emCurso = estornosEmCurso.get(pagamentoId)
  if (emCurso) return emCurso
  const tentativa = executarEstornoPendente(pagamentoId)
  estornosEmCurso.set(pagamentoId, tentativa)
  try {
    return await tentativa
  } finally {
    estornosEmCurso.delete(pagamentoId)
  }
}

async function executarEstornoPendente(pagamentoId: number): Promise<ResultadoEstorno> {
  const pagamento = await pagamentoRepository.buscarParaEstorno(pagamentoId)
  if (!pagamento || !['aprovado', 'estornado'].includes(pagamento.status)
    || !pagamento.estornoSolicitadoEm || !pagamento.cobrancaId) {
    return 'nada'
  }

  // Rede fora de locks. Se um estorno externo já teve sucesso e o COMMIT local falhou, só conclui localmente.
  // Também recupera registros antigos já marcados estornados, que antes saíam da fila sem concluir a venda.
  const consulta = await gatewayPix.consultarCobranca(pagamento.cobrancaId)
  const resultado = await aplicarCobrancaConsultada(pagamento.cobrancaId, consulta)
  if (resultado === 'valor_divergente' || resultado === 'desconhecida') return 'nada'
  const atual = await pagamentoRepository.buscarParaEstorno(pagamentoId)
  if (atual?.status === 'estornado') return consulta.status === 'estornado' ? 'estornado' : 'nada'
  if (!atual || atual.vendaId !== pagamento.vendaId || atual.cobrancaId !== pagamento.cobrancaId
    || atual.status !== 'aprovado' || !atual.estornoSolicitadoEm || consulta.status !== 'aprovado') return 'nada'
  if (atual.tentativas >= maxTentativasEstorno) return 'esgotado'

  const resposta = await gatewayPix.estornar(pagamento.cobrancaId, motivoEstorno, atual.valor)
  // A mensagem "já reembolsada" não traz valor/status. Confirme por consulta antes de concluir localmente.
  if (resposta.jaEstornado) await exigirEstornoNoGateway(pagamento.cobrancaId, atual.valor)
  if (resposta.aprovado || resposta.jaEstornado) {
    // Concluiu o cancelamento (depois do COMMIT): o e-mail de compra cancelada, com o valor devolvido
    if (await concluirEstorno(pagamento.vendaId, pagamentoId, pagamento.cobrancaId)) {
      notificarMudancaStatus(pagamento.vendaId, 'cancelada')
    }
    return 'estornado'
  }

  const erro = (resposta.erro ?? 'erro desconhecido').slice(0, 50)
  const tentativas = await pagamentoRepository.registrarFalhaEstorno(pagamentoId, erro)
  if (tentativas === null) return 'nada'
  console.error(`[estorno] pagamento ${pagamentoId}: tentativa ${tentativas} falhou (${erro})`)
  if (tentativas >= maxTentativasEstorno) console.error(`[estorno] pagamento ${pagamentoId} precisa de ação do admin`)
  return 'falhou'
}

// POST /api/pagamentos/:id/concluir-estorno (admin): o pagamento indevido (em dobro, ou de venda já cancelada) cujo
// estorno automático falhou 5 vezes. O admin devolveu pelo painel da AbacatePay e registra aqui, com o motivo
// obrigatório. Nunca antes das 5 tentativas. O pagamento que confirmou uma venda em cancelamento_solicitado é
// concluído pelo POST /api/vendas/:id/cancelar, que também cancela a venda e devolve o estoque
async function concluirEstornoManual(
  adminId: number,
  pagamentoId: number,
  body: unknown,
): Promise<{ id: number; vendaId: number; status: 'estornado'; statusDetalhe: 'estorno manual' }> {
  const motivo = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).motivo : undefined
  const texto = typeof motivo === 'string' ? motivo.trim() : ''
  if (texto === '') throw new AppError('Dados inválidos', 422, { motivo: 'Descreva como o estorno foi feito.' })
  if (texto.length > 300) {
    throw new AppError('Dados inválidos', 422, { motivo: 'O motivo pode ter até 300 caracteres.' })
  }

  const vendaId = await pagamentoRepository.buscarVendaDoPagamento(pagamentoId)
  if (vendaId === null) throw new AppError('Pagamento não encontrado.', 404)
  const antes = await pagamentoRepository.buscarParaEstorno(pagamentoId)
  if (!antes || antes.status !== 'aprovado' || !antes.estornoSolicitadoEm || antes.tentativas < maxTentativasEstorno) {
    throw new AppError('Este pagamento não está esperando uma devolução manual.', 409)
  }
  const confirmador = await pagamentoRepository.travarConfirmadorEmEstorno(vendaId)
  if (confirmador?.id === pagamentoId) {
    throw new AppError('Este é o pagamento da compra: conclua pelo cancelamento da venda.', 409)
  }
  await exigirEstornoNoGateway(antes.cobrancaId, antes.valor)
  await comTransacao(async (client) => {
    // Ordem venda → pagamento, a de todo o sistema
    const statusVenda = await vendaRepository.travarParaPagamento(vendaId, client)
    const travado = await pagamentoRepository.travar(pagamentoId, client)
    if (!statusVenda || !travado) throw new AppError('Pagamento não encontrado.', 404)
    if (travado.status !== 'aprovado' || !travado.estornoSolicitadoEm || travado.tentativas < maxTentativasEstorno) {
      throw new AppError('Este pagamento não está esperando uma devolução manual.', 409)
    }
    if (travado.cobrancaId !== antes.cobrancaId || travado.valor !== antes.valor) {
      throw new AppError('Pagamento alterado. Consulte novamente.', 409)
    }
    if (statusVenda === 'cancelamento_solicitado' && travado.statusDetalhe !== detalheIndevido) {
      throw new AppError('Este é o pagamento da compra: conclua pelo cancelamento da venda.', 409)
    }
    await pagamentoRepository.marcarEstornoManual(pagamentoId, texto, client)
  })
  console.error(`[estorno] pagamento ${pagamentoId} concluído manualmente pelo admin ${adminId}`)
  return { id: pagamentoId, vendaId, status: 'estornado', statusDetalhe: 'estorno manual' }
}

// ---------- simulação de pagamento (só na demonstração, Lote 13) ----------

// POST /api/pagamentos/:id/simular (admin). A rota só existe com PERMITIR_SIMULACAO_PIX=true e a chave de TESTE
// (simulacaoPixPermitida, conferida de novo aqui). Simula o pagamento na AbacatePay (Dev mode) e já processa a
// cobrança pela mesma função do webhook, para a venda ficar paga na hora, sem esperar o aviso. O webhook que chegar
// depois acha o pagamento aprovado e não faz nada (idempotente)
async function simularPagamento(
  adminId: number,
  pagamentoId: number,
  ator: 'admin' | 'cliente' = 'admin',
): Promise<{ pagamentoId: number; vendaId: number; resultado: ResultadoCobranca }> {
  if (!simulacaoPixPermitida()) throw new Error('Simulação de Pix desligada.')
  const pagamento = await pagamentoRepository.buscarParaEstorno(pagamentoId)
  if (!pagamento) throw new AppError('Pagamento não encontrado.', 404)
  if (pagamento.status !== 'pendente' || !pagamento.cobrancaId || !pagamento.cobrancaId.startsWith('pix_char_')) {
    throw new AppError('Só um Pix pendente, já gerado, pode ter o pagamento simulado.', 409)
  }
  // Fora de transação, como toda chamada ao gateway
  await simuladorPix.simularPagamentoPix(pagamento.cobrancaId)
  console.info(`[pagamento] pagamento ${pagamentoId}: pagamento simulado pelo ${ator} ${adminId} (demonstração)`)
  const resultado = await processarCobranca(pagamento.cobrancaId)
  return { pagamentoId, vendaId: pagamento.vendaId, resultado }
}

// O dono vem da sessão; status, pagamento e cobrança vêm do banco, nunca do corpo da requisição.
async function simularPagamentoDoCliente(clienteId: number, vendaId: number): Promise<void> {
  if (!simulacaoPixPermitida()) throw new AppError('Simulação de pagamento indisponível.', 404)
  const pagamentoId = await comTransacao(async (client) => {
    if (!await clienteRepository.travarParaAlteracao(clienteId, client)) throw new AppError('Faça login para continuar.', 401)
    const venda = await vendaRepository.travarDoCliente(vendaId, clienteId, client)
    if (!venda) throw new AppError('Compra não encontrada.', 404)
    if (['paga', 'em_separacao', 'enviada', 'pronta_retirada', 'entregue'].includes(venda.status)) return null
    if (venda.status !== 'aguardando_pagamento' || venda.expiraEm.getTime() <= Date.now()) {
      throw new AppError(msgNaoPodePagar, 409)
    }
    const pendente = await pagamentoRepository.buscarPendente(vendaId, client, 'pix')
    if (!pendente) throw new AppError('Gere o Pix desta compra antes de simular o pagamento.', 409)
    return pendente.id
  })
  if (pagamentoId !== null) await simularPagamento(clienteId, pagamentoId, 'cliente')
}

// ---------- rede de proteção (reconsulta) ----------

// Detalhe da compra: no máximo 1 consulta a cada 20 s por pagamento (reservarReconsulta), mesmo com o frontend
// perguntando sem parar. Erro aqui (gateway fora, por exemplo) não impede o detalhe: mostra o que o banco tem.
// true = a consulta mudou alguma coisa (quem chama relê a venda)
async function reconsultarPendente(vendaId: number): Promise<boolean> {
  const cobrancaId = await pagamentoRepository.reservarReconsulta(vendaId)
  if (!cobrancaId) return false
  try {
    const resultado = await processarCobranca(cobrancaId)
    return resultado !== 'sem_mudanca' && resultado !== 'desconhecida'
  } catch (err) {
    console.error(`[pagamento] reconsulta da venda ${vendaId} falhou (${codigoDoErro(err)})`)
    return false
  }
}

async function exigirEstornoNoGateway(cobrancaId: string | null, valor: number): Promise<void> {
  if (!cobrancaId) throw new AppError('Não há cobrança para confirmar o estorno.', 409)
  const consulta = await gatewayPix.consultarCobranca(cobrancaId)
  if (consulta.cobrancaId !== cobrancaId || consulta.status !== 'estornado' || consulta.valor !== valor) {
    throw new AppError('O gateway ainda não confirmou a devolução integral. O cancelamento continua pendente.', 409)
  }
}

export const pagamentoService = {
  simularPagamentoDoCliente,
  gerarCartao,
  codigoDoErro,
  gerarPix,
  processarCobranca,
  processarAviso,
  tentarEstornoPendente,
  reconsultarPendente,
  concluirEstornoManual,
  simularPagamento,
  maxTentativasEstorno,

  async confirmarEstornoDaVenda(vendaId: number): Promise<number | null> {
    const pagamento = await pagamentoRepository.travarConfirmadorEmEstorno(vendaId)
    if (!pagamento || pagamento.tentativas < maxTentativasEstorno) return null
    await exigirEstornoNoGateway(pagamento.cobrancaId, pagamento.valor)
    return pagamento.id
  },

  async reconsultarFinanceiro(vendaId: number): Promise<void> {
    for (const cobranca of await pagamentoRepository.buscarCobrancasDaVenda(vendaId)) await processarCobranca(cobranca)
  },

  async exigirPagamentoConfirmado(vendaId: number, client: Queryable): Promise<void> {
    if (!await pagamentoRepository.travarFinanceiro(vendaId, client)) {
      throw new AppError('O pagamento não permite avançar esta compra. Confira a situação financeira.', 409)
    }
  },

  async reconciliar(limite = 50): Promise<{ consultadas: number; erros: number }> {
    let consultadas = 0, erros = 0
    for (const p of await pagamentoRepository.reservarSemCobranca(limite)) {
      try {
        const cob = p.metodo === 'cartao'
          ? p.referencia ? await gatewayCartao.recuperarCheckout(p.referencia) : null
          : await gatewayPix.recuperarCobrancaPix(p.id, p.vendaId, p.valor)
        if (!cob) continue
        const referencia = p.metodo === 'cartao' ? p.referencia : `pagamento-${p.id}`
        if (cob.valor !== p.valor || cob.externalId !== referencia || cob.vendaId !== p.vendaId || cob.pagamentoId !== p.id) {
          throw new Error('Vínculo da cobrança recuperada não confere.')
        }
        // Vincula só se ainda não tem cobrança. Não substituir um vínculo concorrente.
        const vinculada = await pagamentoRepository.vincularCobranca(p.id, p.vendaId, p.valor, cob.cobrancaId)
        if (vinculada) { await processarCobranca(cob.cobrancaId); consultadas++ }
      } catch (err) {
        erros++; console.error(`[reconciliacao] pagamento ${p.id} sem cobrança: ${codigoDoErro(err)}`)
      }
    }
    for (const evento of await pagamentoRepository.reservarEventosPendentes(limite)) {
      try { await processarAviso(evento.eventoId, evento.tipo, evento.cobrancaId) }
      catch (err) { erros++; console.error(`[reconciliacao] evento: ${codigoDoErro(err)}`) }
    }
    for (const cobranca of await pagamentoRepository.reservarReconciliacao(limite)) {
      try { await processarCobranca(cobranca); consultadas++ }
      catch (err) { erros++; console.error(`[reconciliacao] cobrança: ${codigoDoErro(err)}`) }
    }
    return { consultadas, erros }
  },

  // Detalhe da compra (#34): o venda.service chama por aqui, não pelo repository (seção 8)
  async listarDaVenda(vendaId: number): Promise<LinhaPagamento[]> {
    return pagamentoRepository.listarPorVenda(vendaId)
  },

  // #35, dentro da transação do vendaService.cancelar (a venda já travada): o Pix pendente vira cancelado
  async cancelarPendentes(vendaId: number, client: Queryable): Promise<number> {
    return pagamentoRepository.cancelarPendentes(vendaId, client)
  },

  // #35, passo 1 do cancelamento da venda paga (dentro da transação, a venda já travada): trava o pagamento que
  // confirmou a venda e pede o estorno. null = não há pagamento aprovado (quem chama responde 409)
  async pedirEstornoDoCancelamento(vendaId: number, client: Queryable): Promise<number | null> {
    const pagamentoId = await pagamentoRepository.travarConfirmador(vendaId, client)
    if (pagamentoId === null) return null
    await pagamentoRepository.pedirEstorno(pagamentoId, client)
    return pagamentoId
  },

  // #35, conclusão manual pelo admin (dentro da transação, a venda já travada): o pagamento da compra em estorno
  async travarConfirmadorEmEstorno(vendaId: number, client: Queryable): Promise<PagamentoTravado | null> {
    return pagamentoRepository.travarConfirmadorEmEstorno(vendaId, client)
  },

  async marcarEstornoManual(pagamentoId: number, client: Queryable): Promise<void> {
    await pagamentoRepository.marcarEstornoManual(pagamentoId, null, client)
  },

  // #40: os pagamentos para o admin, com o id da cobrança cortado
  async listarParaAdmin(vendaId: number): Promise<PagamentoAdmin[]> {
    return pagamentoRepository.listarParaAdmin(vendaId)
  },

  // Expiração: a cobrança do pagamento pendente da venda, se já foi gravada (sem cobrança não há o que consultar)
  async buscarCobrancaPendente(vendaId: number): Promise<string | null> {
    return pagamentoRepository.buscarCobrancaPendente(vendaId)
  },

  async listarEstornosPendentes(limite: number): Promise<number[]> {
    return pagamentoRepository.listarEstornosPendentes(maxTentativasEstorno, limite)
  },
}
