import { randomUUID } from 'node:crypto'
import type { ProdutoVenda } from '../../types/index.js'
import { estoqueService } from '../estoque/estoque.service.js'
import { AppError } from '../../utils/AppError.js'
import { comTransacao, type Queryable } from '../../utils/transacao.js'
import { ehTipoFicha } from './ficha.definicoes.js'
import { fichaRepository } from './ficha.repository.js'
import { produtoRepository } from './produto.repository.js'
import { lerAtualizacaoProduto, validarProdutoAtualizado } from './produto.atualizacao.js'
import { validarNovoProduto } from './produto.validacao.js'
import type { DetalheProduto, FiltrosProdutos, ListaProdutos } from './produto.types.js'

function tratarConflito(err: unknown): never {
  if (typeof err === 'object' && err !== null && 'code' in err && 'constraint' in err) {
    if (err.code === '23505' && err.constraint === 'peixes_nome_cientifico_key') {
      throw new AppError('Peixe já cadastrado', 409, { 'ficha.dados.nomeCientifico': 'Já existe um peixe com esse nome científico.' })
    }
    if (err.code === '23503' && err.constraint === 'produtos_categoria_id_fkey') {
      throw new AppError('Dados inválidos', 400, { categoriaId: 'Categoria não encontrada.' })
    }
  }
  throw err
}

export const produtoService = {
  listarAdministrativos: (filtros: FiltrosProdutos) => produtoRepository.listarAdministrativos(filtros),

  async buscarAdministrativo(id: number) {
    const produto = await produtoRepository.buscarAdministrativo(id)
    if (!produto) throw new AppError('Produto não encontrado', 404)
    return produto
  },

  async reativar(id: number, body: unknown) {
    if (body !== undefined && (body === null || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)) {
      throw new AppError('Dados inválidos', 400, { body: 'Não envie campos; esta operação apenas reativa o produto do ID informado.' })
    }
    return comTransacao(async (client) => {
      const atual = await produtoRepository.bloquearParaReativacao(id, client)
      if (!atual) throw new AppError('Produto não encontrado', 404)
      // Repetição bem sucedida não escreve, nem muda atualizado_em novamente.
      if (!atual.ativo) await produtoRepository.reativar(id, client)
      const produto = await produtoRepository.buscarAdministrativo(id, client)
      if (!produto) throw new Error('Produto reativado não encontrado na transação.')
      return produto
    })
  },
  async remover(id: number): Promise<void> {
    if (!await produtoRepository.desativar(id)) throw new AppError('Produto não encontrado', 404)
  },

  async atualizar(id: number, body: unknown): Promise<DetalheProduto> {
    const edicao = lerAtualizacaoProduto(body)
    try {
      return await comTransacao(async (client) => {
        const bloqueado = await produtoRepository.bloquearParaEdicao(id, client)
        if (!bloqueado) throw new AppError('Produto não encontrado', 404)
        await produtoRepository.buscarCategoriaParaCadastro(bloqueado.categoriaId, client)
        // Nova leitura após adquirir o lock vê o commit da edição que estava concorrendo.
        const atual = await produtoRepository.buscarPorId(id, client)
        if (!atual) throw new AppError('Produto não encontrado', 404)
        const dados = validarProdutoAtualizado(atual, edicao)
        if (dados.ficha?.tipo === 'condicionadores' && dados.ficha.dados.tipo === 'teste_agua') {
          throw new AppError('Dados inválidos', 400, {
            'ficha.dados.tipo': 'Cadastre este produto na categoria Testes, sem ficha de tratamento.',
          })
        }
        await produtoRepository.atualizar(id, dados, Object.keys(edicao), client)
        if (edicao.ficha && dados.ficha) {
          if (atual.ficha) await fichaRepository.atualizar(id, dados.ficha, Object.keys(edicao.ficha.dados), client)
          else await fichaRepository.inserir(id, dados.ficha, client)
        }
        const atualizado = await produtoRepository.buscarPorId(id, client)
        if (!atualizado) throw new Error('Produto editado não encontrado na própria transação.')
        return atualizado
      })
    } catch (err) {
      tratarConflito(err)
    }
  },

  async criar(body: unknown, autorId?: number): Promise<DetalheProduto> {
    const { estoqueInicial = 0, ...dados } = validarNovoProduto(body)
    if (estoqueInicial > 0 && (!Number.isSafeInteger(autorId) || autorId! < 1)) {
      throw new AppError('Administrador não identificado para registrar o estoque inicial.', 403)
    }
    if (dados.ficha?.tipo === 'condicionadores' && dados.ficha.dados.tipo === 'teste_agua') {
      throw new AppError('Dados inválidos', 400, {
        'ficha.dados.tipo': 'Cadastre este produto na categoria Testes, sem ficha de tratamento.',
      })
    }
    try {
      return await comTransacao(async (client) => {
        const categoria = await produtoRepository.buscarCategoriaParaCadastro(dados.categoriaId, client)
        if (!categoria) throw new AppError('Dados inválidos', 400, { categoriaId: 'Categoria não encontrada.' })
        if (ehTipoFicha(categoria.slug)) {
          if (dados.ficha?.tipo !== categoria.slug) {
            throw new AppError('Dados inválidos', 400, { ficha: `Informe uma ficha do tipo ${categoria.slug}.` })
          }
        } else if (dados.ficha !== null) {
          throw new AppError('Dados inválidos', 400, { ficha: 'Esta categoria não possui ficha especializada.' })
        }
        const id = await produtoRepository.inserir(dados, client)
        if (dados.ficha) await fichaRepository.inserir(id, dados.ficha, client)
        if (estoqueInicial > 0) {
          // Produto, ficha, saldo e histórico confirmam juntos ou são todos revertidos.
          await estoqueService.registrarMovimentacao(autorId!, {
            produtoId: id, tipo: 'entrada', quantidade: estoqueInicial,
            motivo: 'Estoque inicial no cadastro do produto.',
          }, randomUUID(), {}, client)
        }
        const produto = await produtoRepository.buscarPorId(id, client)
        if (!produto) throw new Error('Produto criado não encontrado na própria transação.')
        return produto
      })
    } catch (err) {
      tratarConflito(err)
    }
  },

  async listar(filtros: FiltrosProdutos): Promise<ListaProdutos> {
    return produtoRepository.listar(filtros)
  },

  async buscarPorId(id: number): Promise<DetalheProduto> {
    const produto = await produtoRepository.buscarPorId(id)
    if (!produto) throw new AppError('Produto não encontrado', 404)
    return produto
  },

  // Contrato interno com vendas (D-51): devolve só os encontrados, inclusive inativos; quem chama decide o erro.
  // Com executor (client de comTransacao), trava os produtos em ordem de id até o COMMIT; sem executor, não trava.
  async buscarParaVenda(ids: number[], executor?: Queryable): Promise<ProdutoVenda[]> {
    // Error comum (500), não AppError: vendas valida o body e responde 422 antes; ID inválido aqui é bug de quem chama.
    // Teto 2147483647 = INTEGER do PostgreSQL; acima disso o cast do array falharia no banco.
    if (!Array.isArray(ids) || !ids.every((id) => Number.isSafeInteger(id) && id > 0 && id <= 2147483647)) {
      throw new Error('buscarParaVenda recebeu IDs inválidos.')
    }
    const unicos = [...new Set(ids)]
    // O limite vale depois de remover repetidos: são os IDs que vão para o banco.
    if (unicos.length > 100) throw new Error('buscarParaVenda aceita no máximo 100 IDs.')
    if (!unicos.length) return []
    return produtoRepository.buscarParaVenda(unicos, executor)
  },
}
