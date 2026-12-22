-- Separação comercial: Tratamento preserva o ID/slug e as fichas existentes.
-- Testes é uma categoria de produtos sem ficha especializada (descrição livre).
-- Não reclassifica produtos por nome nem altera pedidos, preços ou estoque.
BEGIN;

UPDATE categorias SET nome = 'Tratamento' WHERE slug = 'condicionadores';

INSERT INTO categorias(nome, slug) VALUES ('Testes', 'testes')
ON CONFLICT (slug) DO UPDATE SET nome = EXCLUDED.nome;

-- Preserva todos os tipos anteriores para permitir editar cadastros existentes.
ALTER TABLE condicionadores DROP CONSTRAINT IF EXISTS condicionadores_tipo_check;
ALTER TABLE condicionadores ADD CONSTRAINT condicionadores_tipo_check
  CHECK (tipo IN ('condicionador', 'medicamento', 'bacterias', 'suplemento',
                  'teste_agua', 'acidificante', 'alcalinizante'));

COMMIT;
