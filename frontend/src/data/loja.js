// Informações institucionais usadas no rodapé, na seção de confiança e nas políticas.
// Onde falta dado real, o texto diz "a definir com a loja" (nada inventado).
import { politicasComerciais } from './politicas'
import { politicasInstitucionais } from './politicas-institucionais'

export const A_DEFINIR = 'a definir com a loja'

export const unidades = [
  {
    id: 'centro',
    unidade: 'Centro',
    linhas: ['Rua Antônio Rocha, 27', 'Centro · São João del Rei/MG'],
    horario: '9h às 18h',
    mapaUrl:
      'https://www.google.com/maps/place/Aquaril%C3%A2ndia/@-21.1324225,-44.2587924,17z/data=!3m1!4b1!4m6!3m5!1s0xa1c88596df8fb1:0xe9529c471598d2b3!8m2!3d-21.1324225!4d-44.2562175!16s%2Fg%2F1th600p_?entry=ttu&g_ep=EgoyMDI2MTAxMy4wIKXMDSoASAFQAw%3D%3D',
  },
  {
    id: 'matosinhos',
    unidade: 'Matosinhos',
    linhas: ['Avenida Josué de Queiroz, 518', 'São João del Rei/MG'],
    horario: '9h às 18h',
    mapaUrl:
      'https://www.google.com/maps/search/?api=1&query=Aquaril%C3%A2ndia%20Matosinhos%20Avenida%20Josu%C3%A9%20de%20Queiroz%20518%20S%C3%A3o%20Jo%C3%A3o%20del-Rei%20MG',
  },
]

export const unidadesParaRetirada = unidades.filter((u) => u.id === 'matosinhos')
export const horarioRetirada = 'Segunda a sexta, das 9h às 18h'
export const orientacaoRetirada = 'Preparação estimada em cerca de 40 minutos após a confirmação do pagamento, durante o horário de atendimento. Aguarde o aviso de pedido pronto antes de retirar.'

export const redes = [
  { nome: 'Instagram', url: 'https://www.instagram.com/aquarilandia/' },
  { nome: 'Facebook', url: 'https://www.facebook.com/aquarilandiasjdr/?locale=pt_BR' },
]

export const formasPagamento = ['PIX', 'Cartão']
export const AVISO_PAGAMENTO =
  'Pague por Pix no site ou por cartão na página da AbacatePay. A compra é confirmada após a aprovação do pagamento.'

export const politicas = {
  ...politicasComerciais,
  ...politicasInstitucionais,
  acessibilidade: {
    titulo: 'Acessibilidade',
    provisoria: false,
    secoes: [
      {
        titulo: 'Libras no site',
        texto:
          'O site usa o VLibras, o tradutor de português para Libras do governo federal. Clique no ícone do VLibras que aparece na tela, espere o avatar abrir e depois clique ou selecione o texto que você quer ver em Libras. A tradução é automática e pode ter imperfeições. Se algo não ficar claro, fale com a gente.',
      },
      {
        titulo: 'Atendimento sem precisar de voz',
        texto:
          'Você não precisa ligar nem falar para comprar ou pedir um orçamento. Tudo pode ser feito pelo site e pelo WhatsApp, por texto.',
      },
      {
        titulo: 'Uso pelo teclado',
        texto:
          'Use a tecla Tab para andar pela página. O link "Pular para o conteúdo" aparece no começo de cada página. A tecla / abre a busca e a tecla Esc fecha janelas e painéis.',
      },
      {
        titulo: 'Encontrou um problema?',
        texto:
          'Se alguma parte do site for difícil de usar para você, conte pelo WhatsApp (por texto). Vamos corrigir o quanto antes.',
      },
    ],
  },
}


// Página "Perguntas frequentes" (item 10): entrega, trocas e pagamento
export const perguntasLoja = [
  {
    grupo: 'Entrega',
    pergunta: 'Vocês entregam em todo o Brasil?',
    resposta: 'As modalidades disponíveis dependem do produto e do endereço informado na compra. O envio para outras cidades depende dos produtos habilitados, dos dados de embalagem e da cobertura das modalidades apresentadas na compra. Peixes vivos são entregues somente em São João del-Rei ou retirados na unidade Matosinhos.',
  },
  {
    grupo: 'Entrega',
    pergunta: 'Posso retirar na loja?',
    resposta: `A retirada de compras online é gratuita e exclusiva na unidade Matosinhos. ${horarioRetirada}. ${orientacaoRetirada} Clientes de qualquer cidade podem retirar, inclusive pedidos com peixes.`,
  },
  { grupo: 'Entrega', pergunta: 'Qual o prazo e o valor do frete?', resposta: 'A entrega própria em São João del-Rei é calculada por bairro, conforme a tabela da loja, com prazo de até 2 dias úteis e entregas de segunda a sexta. Informe o CEP e o bairro no endereço. Localidades sem tarifa cadastrada dependem de confirmação pelo atendimento. A retirada em Matosinhos é gratuita.' },
  { grupo: 'Pagamento', pergunta: 'Quais as formas de pagamento?', resposta: 'Pix, com QR code e copia e cola no site, ou cartão na página de pagamento da AbacatePay.' },
  {
    grupo: 'Pagamento',
    pergunta: 'Paguei. Como sei que deu certo?',
    resposta: 'Depois do pagamento você volta para o site e vê a confirmação. O status da compra também aparece em Minha conta › Minhas compras.',
  },
  { grupo: 'Trocas e cancelamento', pergunta: 'Posso cancelar a compra?', resposta: 'Pode, pelo site, até antes do envio: em Minha conta › Minhas compras, abra a compra e toque em "Cancelar compra".' },
  { grupo: 'Trocas e cancelamento', pergunta: 'Como faço uma troca ou devolução?', resposta: 'Solicite pelos canais oficiais de atendimento, informando o pedido e o motivo. Em compras pela internet, o prazo de arrependimento é de até 7 dias corridos do recebimento. Produtos com defeito, avarias e ocorrências com peixes são atendidos conforme a política de trocas e devoluções, preservando os direitos do consumidor.' },
]
