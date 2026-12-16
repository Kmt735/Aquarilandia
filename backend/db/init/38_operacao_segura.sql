-- Aditiva e reaplicável. Não reenvia notificações de pedidos históricos.
DO $migracao$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  CREATE TABLE IF NOT EXISTS migracoes_aplicacao (
    arquivo TEXT PRIMARY KEY,
    sha256 TEXT CHECK (sha256 ~ '^[a-f0-9]{64}$'),
    aplicado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS notificacoes_pedido (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    historico_id INTEGER NOT NULL UNIQUE REFERENCES historico_status_venda(id),
    venda_id INTEGER NOT NULL REFERENCES vendas(id),
    status TEXT NOT NULL CHECK (status IN ('paga','enviada','pronta_retirada','entregue','cancelada')),
    tentativas INTEGER NOT NULL DEFAULT 0 CHECK (tentativas BETWEEN 0 AND 8),
    proxima_tentativa TIMESTAMPTZ NOT NULL DEFAULT now(),
    reserva UUID,
    reservada_ate TIMESTAMPTZ,
    mensagem JSONB,
    encerrada_em TIMESTAMPTZ,
    enviada_em TIMESTAMPTZ,
    ultimo_erro VARCHAR(40),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS idx_notificacoes_pendentes ON notificacoes_pedido(proxima_tentativa,id)
    WHERE encerrada_em IS NULL;
  CREATE INDEX IF NOT EXISTS idx_pagamentos_sem_cobranca ON pagamentos(reconsultado_em NULLS FIRST,id)
    WHERE gateway_cobranca_id IS NULL;
END
$migracao$;

CREATE OR REPLACE FUNCTION enfileirar_aviso_pedido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status_novo::text IN ('paga','enviada','pronta_retirada','entregue','cancelada')
    AND NOT (NEW.status_novo::text='cancelada' AND NEW.status_anterior::text='aguardando_pagamento' AND NEW.origem='sistema') THEN
    INSERT INTO notificacoes_pedido(historico_id,venda_id,status)
      VALUES(NEW.id,NEW.venda_id,NEW.status_novo::text) ON CONFLICT(historico_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tr_aviso_pedido ON historico_status_venda;
CREATE TRIGGER tr_aviso_pedido AFTER INSERT ON historico_status_venda
  FOR EACH ROW EXECUTE FUNCTION enfileirar_aviso_pedido();

-- A exclusão da conta elimina também o conteúdo dos avisos que ainda não saíram.
CREATE OR REPLACE FUNCTION limpar_avisos_cliente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE notificacoes_pedido n SET mensagem=NULL,encerrada_em=now(),reserva=NULL,reservada_ate=NULL
    FROM vendas v WHERE n.venda_id=v.id AND v.cliente_id=NEW.id AND n.encerrada_em IS NULL;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tr_limpar_avisos_cliente ON clientes;
CREATE TRIGGER tr_limpar_avisos_cliente AFTER UPDATE OF anonimizado_em ON clientes
  FOR EACH ROW WHEN (OLD.anonimizado_em IS NULL AND NEW.anonimizado_em IS NOT NULL)
  EXECUTE FUNCTION limpar_avisos_cliente();

INSERT INTO migracoes_aplicacao(arquivo) VALUES('38_operacao_segura.sql') ON CONFLICT DO NOTHING;
