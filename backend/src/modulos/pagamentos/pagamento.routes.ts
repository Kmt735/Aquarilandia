import { Router } from 'express'
import type { RequestHandler } from 'express'
import { autenticar } from '../../middlewares/autenticar.js'
import { exigirAdmin } from '../../middlewares/exigirAdmin.js'
import { exigirOrigem } from '../../middlewares/exigirOrigem.js'
import { simulacaoPixPermitida } from './gateway.js'
import { pagamentoController } from './pagamento.controller.js'
import { rateLimit } from 'express-rate-limit'
import { verificarWebhook } from './webhook.js'

export const pagamentoRoutes = Router()

// Sem sessão/Origin: a AbacatePay não os envia. Limitar apenas chamadas sem autenticação criptográfica válida.
// A proteção é o webhookSecret na URL e a assinatura do corpo (verificarWebhook), e depois a reconsulta (#47).
// Somente capacidade pública; nunca expõe chave nem segredo.
pagamentoRoutes.get('/configuracao', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ simulacaoPix: simulacaoPixPermitida() })
})
export const limiteWebhookInvalido = rateLimit({ windowMs: 60_000, limit: 120,
  standardHeaders: 'draft-8', legacyHeaders: false, skip: verificarWebhook,
  message: { erro: 'Muitas tentativas. Aguarde antes de tentar novamente.' } })
pagamentoRoutes.post('/webhook', limiteWebhookInvalido, pagamentoController.receberWebhook)
// Lote 12: o admin registra a devolução manual de um pagamento indevido, depois das 5 tentativas automáticas
pagamentoRoutes.post('/:id/concluir-estorno', exigirOrigem, autenticar, exigirAdmin, pagamentoController.concluirEstorno)

// Lote 13: a simulação de Pix da demonstração. A trava vem ANTES de tudo: desligada (sem PERMITIR_SIMULACAO_PIX=true
// ou sem a chave de teste), next('route') pula a rota e o pedido cai no 404 do notFound, igual ao de uma rota que não
// existe (nem o login é conferido, para não revelar que ela existe). Ligada: exigirOrigem, autenticar e exigirAdmin
const somenteNaDemonstracao: RequestHandler = (_req, _res, next) => {
  next(simulacaoPixPermitida() ? undefined : 'route')
}
pagamentoRoutes.post(
  '/:id/simular',
  somenteNaDemonstracao,
  exigirOrigem,
  autenticar,
  exigirAdmin,
  pagamentoController.simular,
)
