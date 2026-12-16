import type { UnidadeRetirada } from './unidades.js'
import { enviarEmail } from '../../utils/email.js'
import { clienteRepository } from '../clientes/cliente.repository.js'
import type { ServicoFrete } from './frete.transporte.js'
import { vendaRepository } from './venda.repository.js'
import { notificacaoRepository } from './notificacao.repository.js'

// E-mail ao cliente quando a venda muda de status (item 1 do PDF). Uma função só, chamada DEPOIS do COMMIT por quem
// mudou o status: o webhook e a reconsulta (paga), o #41 (enviada, pronta_retirada, entregue), o #35 e a conclusão do
// estorno (cancelada). A expiração NÃO avisa: o cliente não pediu nada e a venda nem chegou a ser paga.
// O trigger persiste a intenção na transação; envio/reenvio ficam fora dela e não prendem a resposta HTTP.
// Falhas são persistidas com código curto. Conta anonimizada (sem e-mail) não recebe nada.
// Texto simples: sem link de pagamento, sem código Pix e sem nenhum dado do gateway.

export type StatusAvisado = 'paga' | 'enviada' | 'pronta_retirada' | 'entregue' | 'cancelada'

// O "seam" dos testes, como o gatewayPix: o envio passa SEMPRE por este objeto, que os testes trocam por um falso
export const canalEmail = { enviar: enviarEmail }

// Pedidos antigos sem unidade não recebem um endereço presumido.
const textoRetirada = 'Confirme com o atendimento a unidade de retirada deste pedido.'

export interface DadosAviso {
  unidadeRetirada?: UnidadeRetirada
  servicoFrete?: ServicoFrete
  vendaId: number
  nome: string
  codigoRastreio: string | null
  pagamentoDevolvido: boolean
}

// Exportada para os testes
export function montarAviso(status: StatusAvisado, dados: DadosAviso): { assunto: string; texto: string } {
  const pedido = `pedido #${dados.vendaId}`
  const ola = `Olá, ${dados.nome}.`
  switch (status) {
    case 'paga':
      return {
        assunto: `Pagamento confirmado — ${pedido}`,
        texto: `${ola} Recebemos o pagamento do seu ${pedido}. Agora vamos separar os produtos.`,
      }
    case 'enviada':
      return {
        assunto: `Seu ${pedido} foi enviado`,
        texto: dados.codigoRastreio
          ? `${ola} Seu ${pedido} foi enviado. ${dados.servicoFrete ? `Código de rastreio (${dados.servicoFrete.transportadora})` : 'Código de rastreio dos Correios'}: ${dados.codigoRastreio}.`
          : `${ola} Seu ${pedido} saiu para entrega.`,
      }
    case 'pronta_retirada':
      return {
        assunto: `Seu pedido está pronto para retirada — ${pedido}`,
        texto: `${ola} Seu ${pedido} está pronto para retirada. ${dados.unidadeRetirada ? `Retire na ${dados.unidadeRetirada.nome} (${dados.unidadeRetirada.endereco}), no horário de funcionamento. Leve um documento com foto.` : textoRetirada}`,
      }
    case 'entregue':
      return { assunto: `Pedido entregue — ${pedido}`, texto: `${ola} Seu ${pedido} foi entregue. Obrigado pela compra!` }
    case 'cancelada': {
      const devolvido = dados.pagamentoDevolvido ? ' O valor foi devolvido.' : ''
      return { assunto: `Compra cancelada — ${pedido}`, texto: `${ola} Sua compra (${pedido}) foi cancelada.${devolvido}` }
    }
  }
}

function codigoCurto(err: unknown): string {
  const code = typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : 'erro inesperado'
}

async function montarMensagem(vendaId: number, status: StatusAvisado) {
  const venda = await vendaRepository.buscarParaNotificacao(vendaId)
  if (!venda) return null
  const conta = await clienteRepository.buscarParaAdmin(venda.clienteId)
  if (!conta?.email || conta.anonimizadoEm) return null
  const { assunto, texto } = montarAviso(status, {
    vendaId,
    unidadeRetirada: venda.unidadeRetirada,
    servicoFrete: venda.servicoFrete,
    nome: conta.nome,
    codigoRastreio: venda.codigoRastreio,
    pagamentoDevolvido: venda.pagamentoDevolvido,
  })
  return { para: conta.email, assunto, texto }
}

export async function processarAvisosPendentes(limite = 20, vendaId?: number): Promise<void> {
  await notificacaoRepository.liberarEsgotadas()
  for (let i=0;i<limite;i++) {
    const aviso = await notificacaoRepository.reservar(vendaId)
    if (!aviso) break
    try {
      const atual = await montarMensagem(aviso.vendaId,aviso.status)
      // Nunca reenviar para conta anonimizada ou endereço de e-mail que deixou de pertencer à conta.
      if (!atual || (aviso.mensagem && aviso.mensagem.para !== atual.para)) {
        await notificacaoRepository.encerrar(aviso,false); continue
      }
      const mensagem = aviso.mensagem ?? atual
      if (!aviso.mensagem && !await notificacaoRepository.guardarMensagem(aviso,mensagem)) continue
      await canalEmail.enviar({ ...mensagem, chaveIdempotencia: `pedido-aviso-${aviso.id}` })
      await notificacaoRepository.encerrar(aviso,true)
    } catch {
      await notificacaoRepository.falhar(aviso)
      console.error(`[email] venda ${aviso.vendaId}: aviso pendente; tentativa ${aviso.tentativas}`)
    }
  }
}

// O trigger grava o aviso junto da transação do histórico. Acordar o worker é apenas uma otimização.
export function notificarMudancaStatus(vendaId: number, status: StatusAvisado): void {
  void processarAvisosPendentes(20,vendaId).catch((err: unknown) => {
    console.error(`[email] venda ${vendaId}: aviso de ${status} não enviado (${codigoCurto(err)})`)
  })
}
