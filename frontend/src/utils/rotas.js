import { categoriaNaUrl } from './categorias.js'

export const ROTAS = {
  admin: '/admin',
  adminPedidos: '/admin/pedidos',
  adminProdutos: '/admin/produtos',
  adminEstoque: '/admin/estoque',
  adminOrcamentos: '/admin/orcamentos',
  adminClientes: '/admin/clientes',
  adminAvaliacoes: '/admin/avaliacoes',
  adminNovoItem: '/admin/produtos/novo',
  inicio: '/',
  loja: '/loja',
  peixes: '/peixes',
  compararPeixes: '/peixes/comparar',
  primeiroAquario: '/meu-primeiro-aquario',
  primeiroAquarioAntigo: '/primeiro-aquario',
  // "Meu Primeiro Aquário" tem duas abas: Aprender (o guia) e Montar o meu (o montador)
  montarAquario: '/meu-primeiro-aquario/montar',
  // Endereço antigo do montador: redireciona para a aba Montar
  monteSeuAquario: '/monte-seu-aquario',
  servicos: '/servicos',
  perguntas: '/perguntas-frequentes',
  politicas: '/politicas',
  creditosImagens: '/creditos-imagens',
  // Respostas da avaliação do site (para a apresentação): de propósito fora do menu e do rodapé
  avaliacoes: '/avaliacoes',
  entrar: '/entrar',
  criarConta: '/criar-conta',
  esqueciSenha: '/esqueci-a-senha',
  redefinirSenha: '/redefinir-senha',
  minhaConta: '/minha-conta',
  checkout: '/checkout',
  pagamento: '/pagamento',
}

export function urlLoja({ categoria, disponibilidade } = {}) {
  const params = new URLSearchParams()
  if (categoria) params.set('categoria', categoriaNaUrl(categoria))
  if (disponibilidade) params.set('disponibilidade', disponibilidade)
  const query = params.toString()
  return query ? `${ROTAS.loja}?${query}` : ROTAS.loja
}

export function urlPeixes({ dificuldade } = {}) {
  const params = new URLSearchParams()
  if (dificuldade) params.set('dificuldade', dificuldade)
  const query = params.toString()
  return query ? `${ROTAS.peixes}?${query}` : ROTAS.peixes
}

export const urlCategoria = (categoria) => {
  const slug = typeof categoria === 'object' ? categoria.slug : categoria
  return ['Peixes', 'peixes'].includes(slug) ? ROTAS.peixes : urlLoja({ categoria: slug })
}
export const urlPeixe = (id) => `${ROTAS.peixes}/${id}`
export const urlProduto = (id) => `${ROTAS.loja}/${id}`
export const urlItem = (item) => (item.tipo === 'peixe' && item.ficha ? urlPeixe(item.id) : urlProduto(item.id))
export const urlPolitica = (tipo) => `${ROTAS.politicas}/${tipo}`
export const urlCompra = (id) => `${ROTAS.minhaConta}/compras/${id}`
export const urlEtapaCheckout = (etapa) => `${ROTAS.checkout}/${etapa}`
export const urlEditarItem = (id) => `${ROTAS.adminProdutos}/${id}/editar`
export const urlPedidoAdmin = (id) => `${ROTAS.adminPedidos}/${id}`
// Montador numa etapa específica (ex.: o guia leva direto à escolha dos peixes)
export const urlMontar = (etapa) => (etapa ? `${ROTAS.montarAquario}?etapa=${etapa}` : ROTAS.montarAquario)
