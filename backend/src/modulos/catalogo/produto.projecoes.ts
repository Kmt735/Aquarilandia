// Aliases p (produto), c (categoria) e f (ficha de peixe) são fixos nas consultas.
export const camposPublicosProduto = `p.id, p.categoria_id AS "categoriaId", c.slug AS categoria,
  p.nome, p.descricao, p.marca, p.preco,
  p.imagem_url AS "imagemUrl", (p.estoque > 0) AS "emEstoque"`

export const fichaPeixePublica = `json_build_object('tipo', 'peixes', 'dados', json_build_object(
  'nomeCientifico', f.nome_cientifico, 'origem', f.origem, 'tipoAgua', f.tipo_agua,
  'tamanhoAdultoCm', f.tamanho_adulto_cm, 'tempMinC', f.temp_min_c, 'tempMaxC', f.temp_max_c,
  'phMin', f.ph_min, 'phMax', f.ph_max, 'aquarioMinLitros', f.aquario_min_litros,
  'temperamento', f.temperamento, 'nivelNatacao', f.nivel_natacao, 'cardumeMinimo', f.cardume_minimo,
  'dieta', f.dieta, 'dificuldade', f.dificuldade
))`

// Mesma lista fechada de campos no detalhe e na listagem com ficha.
export const fichaProdutoPublica = `CASE c.slug
                WHEN 'peixes' THEN (
                  SELECT ${fichaPeixePublica} FROM peixes AS f WHERE f.produto_id = p.id
                )
                WHEN 'aquarios' THEN (
                  SELECT json_build_object('tipo', 'aquarios', 'dados', ficha)
                    FROM (SELECT volume_litros AS "volumeLitros", comprimento_cm AS "comprimentoCm",
                                 largura_cm AS "larguraCm", altura_cm AS "alturaCm", material,
                                 tipo_agua AS "tipoAgua"
                            FROM aquarios WHERE produto_id = p.id) AS ficha
                )
                WHEN 'filtros' THEN (
                  SELECT json_build_object('tipo', 'filtros', 'dados', ficha)
                    FROM (SELECT tipo, vazao_lh AS "vazaoLh", aquario_max_litros AS "aquarioMaxLitros",
                                 potencia_w AS "potenciaW", voltagem, midias_inclusas AS "midiasInclusas"
                            FROM filtros WHERE produto_id = p.id) AS ficha
                )
                WHEN 'bombas' THEN (
                  SELECT json_build_object('tipo', 'bombas', 'dados', ficha)
                    FROM (SELECT tipo, vazao_lh AS "vazaoLh", altura_max_m AS "alturaMaxM", saidas,
                                 potencia_w AS "potenciaW", voltagem
                            FROM bombas WHERE produto_id = p.id) AS ficha
                )
                WHEN 'iluminacao' THEN (
                  SELECT json_build_object('tipo', 'iluminacao', 'dados', ficha)
                    FROM (SELECT tecnologia, potencia_w AS "potenciaW", comprimento_cm AS "comprimentoCm",
                                 espectro, temperatura_cor_k AS "temperaturaCorK", voltagem
                            FROM iluminacao WHERE produto_id = p.id) AS ficha
                )
                WHEN 'termostatos' THEN (
                  SELECT json_build_object('tipo', 'termostatos', 'dados', ficha)
                    FROM (SELECT potencia_w AS "potenciaW", aquario_min_litros AS "aquarioMinLitros",
                                 aquario_max_litros AS "aquarioMaxLitros", temp_min_c AS "tempMinC",
                                 temp_max_c AS "tempMaxC", ajustavel, voltagem
                            FROM termostatos WHERE produto_id = p.id) AS ficha
                )
                WHEN 'racoes' THEN (
                  SELECT json_build_object('tipo', 'racoes', 'dados', ficha)
                    FROM (SELECT formato, peso_g AS "pesoG", tipo_agua AS "tipoAgua",
                                 indicada_para AS "indicadaPara"
                            FROM racoes WHERE produto_id = p.id) AS ficha
                )
                WHEN 'condicionadores' THEN (
                  SELECT json_build_object('tipo', 'condicionadores', 'dados', ficha)
                    FROM (SELECT tipo, volume_ml AS "volumeMl", dosagem, principio_ativo AS "principioAtivo",
                                 tipo_agua AS "tipoAgua"
                            FROM condicionadores WHERE produto_id = p.id) AS ficha
                )
                WHEN 'substratos' THEN (
                  SELECT json_build_object('tipo', 'substratos', 'dados', ficha)
                    FROM (SELECT tipo, peso_kg AS "pesoKg", granulometria_mm AS "granulometriaMm", cor,
                                 altera_ph AS "alteraPh"
                            FROM substratos WHERE produto_id = p.id) AS ficha
                )
                WHEN 'plantas' THEN (
                  SELECT json_build_object('tipo', 'plantas', 'dados', ficha)
                    FROM (SELECT nome, posicao, iluminacao_exigida AS "iluminacaoExigida",
                                 precisa_co2 AS "precisaCo2", crescimento, dificuldade,
                                 temp_min_c AS "tempMinC", temp_max_c AS "tempMaxC"
                            FROM plantas WHERE produto_id = p.id) AS ficha
                )
                WHEN 'decoracoes' THEN (
                  SELECT json_build_object('tipo', 'decoracoes', 'dados', ficha)
                    FROM (SELECT material, material_natural AS "materialNatural",
                                 comprimento_cm AS "comprimentoCm", largura_cm AS "larguraCm",
                                 altura_cm AS "alturaCm", seguro_marinho AS "seguroMarinho"
                            FROM decoracoes WHERE produto_id = p.id) AS ficha
                )
                ELSE NULL
              END`
