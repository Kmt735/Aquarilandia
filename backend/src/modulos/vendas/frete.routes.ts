import { Router } from 'express'
import { exigirOrigem } from '../../middlewares/exigirOrigem.js'
import { limiteFrete } from '../../middlewares/rateLimit.js'
import { freteController } from './frete.controller.js'
import { cepService } from './cep.service.js'

export const freteRoutes = Router()

// Mesmo backend: mantém a CSP do navegador e a validação por CEP compartilhada com o checkout.
freteRoutes.get('/cep/:cep', limiteFrete, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(await cepService.consultar(String(req.params.cep)))
})

// Pública: o carrinho cota antes do login. exigirOrigem antes do limite, para pedido de outro site nem contar
freteRoutes.post('/calcular', exigirOrigem, limiteFrete, freteController.calcular)
