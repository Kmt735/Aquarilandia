import { db } from '../../config/db.js'
import type { ProdutoVenda } from '../../types/index.js'
import type { Queryable } from '../../utils/transacao.js'
import type { Categoria } from './categoria.types.js'
import { camposPublicosProduto, fichaProdutoPublica } from './produto.projecoes.js'
import type { DetalheProduto, DetalheProdutoAdministrativo, FiltrosProdutos, ListaProdutos, ListaProdutosAdministrativos, NovoProduto, OrdemProdutos } from './produto.types.js'

const ordenacoes: Record<OrdemProdutos, string> = {
  nome: 'nome ASC, id ASC',
  preco: 'preco ASC, id ASC',
  '-preco': 'preco DESC, id ASC',
}

// Aliases internos fixos: reaproveita a projeção do detalhe somente após paginar.
const fichaDaPagina = fichaProdutoPublica.replaceAll('c.slug', 'selecionados.categoria').replaceAll('p.id', 'selecionados.id')

export const produtoRepository = {
  async desativar(id: number): Promise<boolean> {
    // Uma única escrita é atômica. O lock do UPDATE serializa com PATCH e outro DELETE;
    // após esperar, o PostgreSQL reavalia ativo para não editar/desativar uma linha antiga.
    const { rows } = await db.query<{ id: number }>(
      'UPDATE produtos SET ativo = false, atualizado_em = now() WHERE id = $1 AND ativo RETURNING id', [id],
    )
    return rows.length > 0
  },

  async bloquearParaEdicao(id: number, executor: Queryable = db): Promise<{ categoriaId: number } | null> {
    const { rows } = await executor.query<{ categoriaId: number }>(
      // A edição não muda chaves: este lock serializa PATCHs e permite as leituras de FK.
      'SELECT categoria_id AS "categoriaId" FROM produtos WHERE id = $1 AND ativo FOR NO KEY UPDATE', [id],
    )
    return rows[0] ?? null
  },

  async atualizar(id: number, dados: NovoProduto, campos: string[], executor: Queryable = db): Promise<void> {
    const colunas = { nome: 'nome', descricao: 'descricao', marca: 'marca', preco: 'preco' } as const
    const selecionados = (Object.keys(colunas) as (keyof typeof colunas)[]).filter((campo) => campos.includes(campo))
    // Mesmo numa edição só da ficha o produto recebe atualizado_em, mantendo o lock até COMMIT.
    const { rows } = await executor.query<{ id: number }>(
      `UPDATE produtos SET ${selecionados.map((campo, i) => `${colunas[campo]} = $${i + 2}, `).join('')}atualizado_em = now()
        WHERE id = $1 AND ativo RETURNING id`,
      [id, ...selecionados.map((campo) => dados[campo])],
    )
    if (!rows.length) throw new Error('Produto deixou de estar disponível durante a edição.')
  },

  async buscarCategoriaParaCadastro(id: number, executor: Queryable = db): Promise<Categoria | null> {
    // FOR SHARE mantém categoria/slug estáveis até produto e ficha estarem confirmados.
    const { rows } = await executor.query<Categoria>('SELECT id, nome, slug FROM categorias WHERE id = $1 FOR SHARE', [id])
    return rows[0] ?? null
  },

  async inserir(dados: NovoProduto, executor: Queryable = db): Promise<number> {
    const { rows } = await executor.query<{ id: number }>(
      `INSERT INTO produtos (categoria_id, nome, descricao, marca, preco, estoque)
       VALUES ($1, $2, $3, $4, $5, 0) RETURNING id`,
      [dados.categoriaId, dados.nome, dados.descricao, dados.marca, dados.preco],
    )
    return rows[0].id
  },

  listar: (filtros: FiltrosProdutos) => listarProdutos(filtros, false),
  listarAdministrativos: (filtros: FiltrosProdutos) => listarProdutos(filtros, true),
  buscarPorId: (id: number, executor: Queryable = db) => buscarProduto(id, executor, false),
  buscarAdministrativo: (id: number, executor: Queryable = db) => buscarProduto(id, executor, true),

  async bloquearParaReativacao(id: number, executor: Queryable): Promise<{ ativo: boolean } | null> {
    const { rows } = await executor.query<{ ativo: boolean }>(
      'SELECT ativo FROM produtos WHERE id = $1 FOR NO KEY UPDATE', [id],
    )
    return rows[0] ?? null
  },

  async reativar(id: number, executor: Queryable): Promise<void> {
    await executor.query('UPDATE produtos SET ativo = true, atualizado_em = now() WHERE id = $1 AND NOT ativo', [id])
  },

  async buscarParaVenda(ids: number[], executor?: Queryable): Promise<ProdutoVenda[]> {
    // Sem executor (cotação de frete): leitura simples no pool, sem trava; fora de transação ela não serviria.
    if (!executor) {
      const { rows } = await db.query<ProdutoVenda>(sqlBuscarParaVenda, [ids])
      return rows
    }
    // Com o client da transação da venda: trava só as linhas de produtos (não categorias) até o COMMIT/ROLLBACK.
    // A ordem por id é a MESMA do estoqueService.baixarParaVenda; travar em outra ordem permite deadlock
    // entre duas vendas com os mesmos produtos. NO KEY UPDATE é o mesmo modo da baixa e não bloqueia as FKs.
    const { rows } = await executor.query<ProdutoVenda>(`${sqlBuscarParaVenda}\n   FOR NO KEY UPDATE OF p`, [ids])
    return rows
  },
}

const sqlBuscarParaVenda = `SELECT p.id, p.nome, p.preco, p.ativo, c.slug AS categoria
    FROM produtos AS p
    JOIN categorias AS c ON c.id = p.categoria_id
   WHERE p.id = ANY($1::integer[])
   ORDER BY p.id`

function listarProdutos(filtros: FiltrosProdutos, administrativo: false): Promise<ListaProdutos>
function listarProdutos(filtros: FiltrosProdutos, administrativo: true): Promise<ListaProdutosAdministrativos>
async function listarProdutos(filtros: FiltrosProdutos, administrativo: boolean): Promise<ListaProdutos | ListaProdutosAdministrativos> {
    // Somente fragmentos fixos entram na ordenação; todos os valores usam parâmetros.
    const ordem = ordenacoes[filtros.ordem]
    const busca = filtros.busca === undefined ? null : `%${filtros.busca.replace(/[!%_]/g, '!$&')}%`
    const { rows } = await db.query<ListaProdutos>(
      `WITH filtrados AS (
         SELECT ${camposPublicosProduto}${administrativo ? ', p.ativo' : ''}
           FROM produtos AS p
           JOIN categorias AS c ON c.id = p.categoria_id
          WHERE ${administrativo ? '($14::boolean IS NULL OR p.ativo = $14)' : 'p.ativo'}
            AND ($1::text IS NULL OR c.slug = $1)
            AND ($2::text IS NULL OR p.nome ILIKE $2 ESCAPE '!'
                 OR p.descricao ILIKE $2 ESCAPE '!' OR p.marca ILIKE $2 ESCAPE '!')
            AND ($3::integer IS NULL OR p.preco >= $3)
            AND ($4::integer IS NULL OR p.preco <= $4)
            AND ($7::text IS NULL
                 OR (c.slug = 'peixes' AND EXISTS (
                   SELECT 1 FROM peixes AS f WHERE f.produto_id = p.id AND f.tipo_agua = $7
                 ))
                 OR (c.slug = 'aquarios' AND $7 IN ('doce', 'marinho') AND EXISTS (
                   SELECT 1 FROM aquarios AS a WHERE a.produto_id = p.id AND a.tipo_agua IN ($7, 'ambos')
                 ))
                 OR (c.slug = 'racoes' AND $7 IN ('doce', 'marinho') AND EXISTS (
                   SELECT 1 FROM racoes AS r WHERE r.produto_id = p.id AND r.tipo_agua IN ($7, 'ambos')
                 ))
                 OR (c.slug = 'condicionadores' AND $7 IN ('doce', 'marinho') AND EXISTS (
                   SELECT 1 FROM condicionadores AS cnd
                    WHERE cnd.produto_id = p.id AND cnd.tipo_agua IN ($7, 'ambos')
                 ))
                 OR (c.slug = 'decoracoes' AND EXISTS (
                   SELECT 1 FROM decoracoes AS d WHERE d.produto_id = p.id
                     AND ($7 = 'doce' OR ($7 = 'marinho' AND d.seguro_marinho))
                 )))
            AND (($8::integer IS NULL AND $9::integer IS NULL)
                 OR (c.slug = 'aquarios' AND EXISTS (
                   SELECT 1 FROM aquarios AS a WHERE a.produto_id = p.id
                     AND ($8::integer IS NULL OR a.volume_litros >= $8)
                     AND ($9::integer IS NULL OR a.volume_litros <= $9)
                 )))
            AND ($10::integer IS NULL
                 OR (c.slug = 'filtros' AND EXISTS (
                   SELECT 1 FROM filtros AS f WHERE f.produto_id = p.id AND f.vazao_lh >= $10
                 ))
                 OR (c.slug = 'bombas' AND EXISTS (
                   SELECT 1 FROM bombas AS b WHERE b.produto_id = p.id AND b.vazao_lh >= $10
                 )))
            AND ($11::boolean IS NULL OR (c.slug = 'substratos' AND EXISTS (
                  SELECT 1 FROM substratos AS s WHERE s.produto_id = p.id AND (s.tipo = 'fertil') = $11
                )))
            AND (($12::boolean IS NULL AND $13::text IS NULL)
                 OR (c.slug = 'plantas' AND EXISTS (
                   SELECT 1 FROM plantas AS pl WHERE pl.produto_id = p.id
                     AND ($12::boolean IS NULL OR pl.precisa_co2 = $12)
                     AND ($13::text IS NULL OR pl.iluminacao_exigida = $13)
                 )))
       )
       SELECT COALESCE(
                (SELECT json_agg(pagina ORDER BY ${ordem})
                   FROM (
                     SELECT selecionados.*${filtros.incluirFicha ? `, ${fichaDaPagina} AS ficha` : ''}
                       FROM (
                         SELECT id, "categoriaId", categoria, nome, descricao, marca, preco, "imagemUrl", "emEstoque"${administrativo ? ', ativo' : ''}
                           FROM filtrados
                          ORDER BY ${ordem}
                          LIMIT $5 OFFSET $6
                       ) AS selecionados
                   ) AS pagina),
                '[]'::json
              ) AS itens,
              (SELECT COUNT(*)::integer FROM filtrados) AS total`,
      [filtros.categoria ?? null, busca, filtros.precoMin ?? null, filtros.precoMax ?? null,
        filtros.limite, (filtros.pagina - 1) * filtros.limite, filtros.tipoAgua ?? null,
        filtros.volumeMin ?? null, filtros.volumeMax ?? null, filtros.vazaoMin ?? null,
        filtros.indicadoPlantado ?? null, filtros.precisaCo2 ?? null, filtros.iluminacao ?? null, ...(administrativo ? [filtros.ativo ?? null] : [])],
    )

    return rows[0]
}

function buscarProduto(id: number, executor: Queryable, administrativo: false): Promise<DetalheProduto | null>
function buscarProduto(id: number, executor: Queryable, administrativo: true): Promise<DetalheProdutoAdministrativo | null>
async function buscarProduto(id: number, executor: Queryable, administrativo: boolean): Promise<DetalheProduto | DetalheProdutoAdministrativo | null> {
    // A categoria escolhe uma única ficha. Produto sem linha de detalhe retorna ficha null.
    const { rows } = await executor.query<DetalheProduto>(
      `SELECT ${camposPublicosProduto}${administrativo ? ', p.ativo' : ''},
              ${fichaProdutoPublica} AS ficha
         FROM produtos AS p
         JOIN categorias AS c ON c.id = p.categoria_id
        WHERE p.id = $1${administrativo ? '' : ' AND p.ativo'}`,
      [id],
    )

    return rows[0] ?? null
}
