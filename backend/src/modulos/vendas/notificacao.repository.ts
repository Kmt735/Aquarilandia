import { randomUUID } from 'node:crypto'
import { db } from '../../config/db.js'
import type { MensagemEmail } from '../../utils/email.js'
import type { StatusAvisado } from './vendaNotificacoes.js'

export interface AvisoPendente {
  id: string; vendaId: number; status: StatusAvisado; tentativas: number
  reserva: string; mensagem: MensagemEmail | null
}

export const notificacaoRepository = {
  async reservar(vendaId?: number): Promise<AvisoPendente | null> {
    const reserva = randomUUID()
    const { rows } = await db.query<AvisoPendente>(
      `WITH candidato AS (
         SELECT n.id FROM notificacoes_pedido n
         WHERE n.encerrada_em IS NULL AND n.tentativas < 8 AND n.proxima_tentativa <= clock_timestamp()
           AND (n.reservada_ate IS NULL OR n.reservada_ate < clock_timestamp())
           AND ($1::integer IS NULL OR n.venda_id=$1)
           AND NOT EXISTS(SELECT 1 FROM notificacoes_pedido anterior
             WHERE anterior.venda_id=n.venda_id AND anterior.id<n.id AND anterior.encerrada_em IS NULL)
         ORDER BY n.proxima_tentativa,n.id LIMIT 1 FOR UPDATE SKIP LOCKED
       ) UPDATE notificacoes_pedido n SET reserva=$2,reservada_ate=clock_timestamp()+interval '2 minutes',
         tentativas=n.tentativas+1 FROM candidato c WHERE n.id=c.id
       RETURNING n.id::text,n.venda_id AS "vendaId",n.status,n.tentativas,n.reserva,n.mensagem`, [vendaId ?? null,reserva])
    return rows[0] ?? null
  },
  async guardarMensagem(aviso: AvisoPendente, mensagem: MensagemEmail): Promise<boolean> {
    const { rowCount } = await db.query(`UPDATE notificacoes_pedido SET mensagem=$3
      WHERE id=$1 AND reserva=$2 AND encerrada_em IS NULL`, [aviso.id,aviso.reserva,JSON.stringify(mensagem)])
    return rowCount === 1
  },
  async encerrar(aviso: AvisoPendente, enviada: boolean): Promise<void> {
    await db.query(`UPDATE notificacoes_pedido SET encerrada_em=now(),enviada_em=CASE WHEN $3 THEN now() ELSE NULL END,
      mensagem=NULL,reserva=NULL,reservada_ate=NULL,ultimo_erro=NULL WHERE id=$1 AND reserva=$2`, [aviso.id,aviso.reserva,enviada])
  },
  async falhar(aviso: AvisoPendente): Promise<void> {
    await db.query(`UPDATE notificacoes_pedido SET reserva=NULL,reservada_ate=NULL,ultimo_erro='ENVIO_FALHOU',
      proxima_tentativa=clock_timestamp()+make_interval(mins => LEAST(60,power(2,tentativas)::integer)),
      encerrada_em=CASE WHEN tentativas>=8 THEN now() ELSE NULL END,
      mensagem=CASE WHEN tentativas>=8 THEN NULL ELSE mensagem END WHERE id=$1 AND reserva=$2`, [aviso.id,aviso.reserva])
  },
  async liberarEsgotadas(): Promise<void> {
    // Inclusive processo encerrado depois de reservar a oitava tentativa.
    await db.query(`UPDATE notificacoes_pedido SET encerrada_em=now(),mensagem=NULL,reserva=NULL,reservada_ate=NULL,
      ultimo_erro='TENTATIVAS_ESGOTADAS' WHERE encerrada_em IS NULL AND tentativas>=8 AND reservada_ate<clock_timestamp()`)
  },
}
