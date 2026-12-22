-- Corrige a classificação explícita anterior, sem inferir pelo nome do produto.
-- A ficha antiga permanece armazenada; a categoria Testes usa descrição livre.
-- IDs dos produtos, estoque, preços, imagens e referências dos pedidos não mudam.
BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM categorias WHERE slug = 'testes') THEN
    RAISE EXCEPTION 'Aplique a migração 39 antes de reclassificar os testes de água.';
  END IF;
END $$;

UPDATE produtos AS p
   SET categoria_id = (SELECT id FROM categorias WHERE slug = 'testes'),
       atualizado_em = now()
  FROM categorias AS c, condicionadores AS f
 WHERE c.id = p.categoria_id AND c.slug = 'condicionadores'
   AND f.produto_id = p.id AND f.tipo = 'teste_agua';

COMMIT;
