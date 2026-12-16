import { empresa } from './empresa'

const identificacao = `${empresa.nomeFantasia} — ${empresa.razaoSocial}, CNPJ ${empresa.cnpj}, com endereço em ${empresa.endereco}.`
const atendimento = `O atendimento é realizado pelo WhatsApp ${empresa.whatsapp}, acessível pelo botão de WhatsApp do site. Informe o número do pedido quando a solicitação se referir a uma compra.`

// Textos correspondentes às funcionalidades e aos provedores atuais do site.
// Referências: LGPD, CDC e Decreto 7.962/2013; rever quando o tratamento ou a operação mudar.
export const politicasInstitucionais = {
  privacidade: {
    titulo: 'Política de privacidade',
    provisoria: false,
    introducao: 'Esta política explica quais dados pessoais são utilizados na loja virtual Aquarilândia, para quais finalidades e como entrar em contato sobre seus direitos.',
    secoes: [
      {
        titulo: '1. Responsável e contato',
        blocos: [
          `${identificacao} Esta empresa é responsável pelas decisões sobre o tratamento de dados pessoais realizado pela loja virtual.`,
          `Para dúvidas sobre privacidade ou solicitações relacionadas aos seus dados, entre em contato pelo WhatsApp ${empresa.whatsapp}, disponível no site. Não envie senhas ou dados completos de cartão pelo atendimento.`,
        ],
      },
      {
        titulo: '2. Dados utilizados',
        blocos: [
          { lista: [
            'Cadastro e conta: nome, e-mail, telefone e senha protegida por hash. A senha não é armazenada em texto legível.',
            'Endereços e compras: endereço informado, produtos, quantidades, valores, modalidade de entrega ou unidade de retirada e histórico de pedidos.',
            'Pagamentos: identificadores de cobranças, valores, situação do pagamento e informações necessárias para conciliar pagamentos, cancelamentos e reembolsos.',
            'Acesso e segurança: endereço IP, informações do navegador, datas e registros de acesso e de sessão.',
            'Atendimento e avaliações: informações encaminhadas ao falar com a loja, notas e comentários enviados nos formulários de avaliação.',
          ] },
          'O pagamento por cartão é preenchido na página da AbacatePay. O site da Aquarilândia não recebe nem armazena o número completo ou o código de segurança do cartão.',
        ],
      },
      {
        titulo: '3. Finalidades e fundamentos do tratamento',
        blocos: [
          'Utilizamos os dados necessários para criar e administrar a conta, atender solicitações, processar compras, preparar entregas ou retiradas, enviar mensagens sobre pedidos e recuperar o acesso à conta. Essas operações estão relacionadas à execução do contrato ou a procedimentos solicitados antes da compra.',
          'Também podemos tratar dados para cumprir obrigações legais e regulatórias e exercer direitos em processos. A prevenção de fraudes e a proteção do site e das contas podem se apoiar no legítimo interesse, observados a necessidade do tratamento e os direitos do titular.',
          'Quando um tratamento depender de consentimento, sua finalidade será informada e o consentimento poderá ser revogado. O aceite dos termos no cadastro não representa autorização geral para publicidade.',
        ],
      },
      {
        titulo: '4. Prestadores e compartilhamento',
        blocos: [
          { lista: [
            'HostGator: infraestrutura de hospedagem e armazenamento do site e do banco de dados.',
            'AbacatePay: processamento de pagamentos, confirmação de cobranças e reembolsos.',
            'Resend: envio dos e-mails de recuperação de senha e de comunicação sobre compras.',
            'ViaCEP: consulta do CEP para validar a cidade e o estado de entrega.',
            'Google Fonts: carregamento das fontes utilizadas na apresentação do site. Esse acesso transmite informações técnicas de conexão ao provedor.',
            'Melhor Envio: cotação de transporte com CEPs, produtos, quantidades, valores, peso e medidas dos volumes.',
            'Equipe de entrega ou transportadora da modalidade escolhida: informações necessárias para entregar e acompanhar o pedido.',
          ] },
          'Ao utilizar o WhatsApp ou acessar redes sociais pelo site, você também utiliza serviços desses provedores, sujeitos às respectivas políticas de privacidade. O recurso de acessibilidade VLibras carrega componentes externos do serviço governamental.',
          'Dados também poderão ser fornecidos a autoridades quando houver obrigação legal. O compartilhamento deve se limitar ao necessário para cada finalidade. Alguns prestadores podem realizar tratamento fora do Brasil, observadas as regras aplicáveis à transferência internacional de dados.',
        ],
      },
      {
        titulo: '5. Cookies e armazenamento no navegador',
        blocos: [
          'O site utiliza um cookie de sessão para manter sua autenticação. Em produção, ele é transmitido por conexão HTTPS e não fica disponível para leitura pelo JavaScript da página.',
          'Também utilizamos armazenamento no navegador para manter o carrinho, a preferência de tema, escolhas do montador de aquário, progresso dos guias e informações de funcionamento da interface. Os lembretes de avaliação ficam no navegador. O feedback sobre o site é enviado à loja para consulta privada. Avaliações de produtos são vinculadas à conta e a uma compra entregue e podem ser publicadas, após moderação, com a nota, o nome de exibição e o comentário. Não inclua dados pessoais de terceiros ou dados de pagamento no comentário.',
          'Você pode remover esses registros nas configurações do navegador. Isso pode encerrar o acesso à conta, apagar o carrinho e remover preferências salvas. Serviços externos acessados pelo site podem utilizar tecnologias próprias, descritas em suas políticas.',
        ],
      },
      {
        titulo: '6. Conservação e segurança',
        blocos: [
          'O site utiliza HTTPS, controle de acesso às contas e proteção das senhas por hash. Essas medidas reduzem riscos, mas nenhum sistema elimina completamente a possibilidade de incidentes.',
          'A conservação dos dados considera a finalidade de uso, a existência de compras em andamento, obrigações legais e a necessidade de exercer direitos. A exclusão da conta não apaga automaticamente os registros de compras que precisem ser conservados, nem elimina imediatamente dados existentes em cópias de segurança.',
          'Na área da conta, é possível solicitar sua exclusão. Havendo compras em andamento, o site orientará concluir ou cancelar esses pedidos antes da exclusão. Outras solicitações sobre conservação, bloqueio ou eliminação podem ser encaminhadas ao atendimento para avaliação conforme a legislação.',
        ],
      },
      {
        titulo: '7. Seus direitos',
        blocos: [
          'Você pode solicitar confirmação do tratamento, acesso, correção e informações sobre uso e compartilhamento de seus dados. Nas hipóteses aplicáveis, também pode solicitar anonimização, bloqueio, eliminação, portabilidade, revogação do consentimento, informação sobre as consequências de não consentir e revisão de decisões tomadas unicamente por tratamento automatizado que afetem seus interesses.',
          `Encaminhe a solicitação pelo WhatsApp ${empresa.whatsapp}. Poderemos solicitar informações proporcionais para confirmar sua identidade e evitar acesso indevido. O exercício dos direitos é gratuito e será atendido nos termos e prazos legais, consideradas as hipóteses de conservação obrigatória.`,
          'Você também pode apresentar uma petição à Autoridade Nacional de Proteção de Dados (ANPD) e recorrer aos órgãos de defesa do consumidor.',
        ],
      },
      {
        titulo: '8. Atualizações',
        texto: 'Esta política pode ser atualizada para refletir mudanças no site, nos prestadores ou nas obrigações aplicáveis. A versão disponível nesta página deve ser consultada sempre que houver dúvidas sobre o tratamento dos dados.',
      },
    ],
  },
  termos: {
    titulo: 'Termos de uso',
    provisoria: false,
    introducao: 'Estes termos apresentam as condições de uso da loja virtual Aquarilândia e de realização de compras. As políticas de entrega, frete, trocas e devoluções complementam estas condições.',
    secoes: [
      { titulo: '1. Identificação e atendimento', blocos: [identificacao, atendimento] },
      {
        titulo: '2. Conta e uso do site',
        blocos: [
          'Para comprar, informe dados corretos e mantenha seus contatos e endereços atualizados. Guarde sua senha e não compartilhe o acesso à conta. Se identificar uso indevido, entre em contato com a loja.',
          'O site deve ser utilizado de boa-fé. Não são permitidos acessos não autorizados a contas de terceiros, tentativas de fraude ou ações que prejudiquem a disponibilidade e a segurança do serviço.',
          'Os dados pessoais são tratados conforme a política de privacidade disponível neste site.',
        ],
      },
      {
        titulo: '3. Produtos e informações',
        blocos: [
          'Confira a descrição, as características, o preço e a disponibilidade do produto antes de concluir a compra. Para animais vivos, observe as informações da espécie e as orientações de transporte, aclimatação e cuidados fornecidas pela loja.',
          'Ferramentas de montagem de aquários e guias oferecem apoio à escolha. Para esclarecer dúvidas sobre compatibilidade, medidas ou cuidados, consulte a equipe antes de comprar.',
        ],
      },
      {
        titulo: '4. Pedido e pagamento',
        blocos: [
          'Revise os itens, quantidades, endereço ou unidade de retirada, frete e valor total apresentados na finalização. O sistema confere os preços e o estoque ao criar o pedido. Alterações identificadas antes da conclusão serão informadas para nova conferência.',
          'O pagamento pode ser feito por Pix ou por cartão, conforme as opções disponíveis na finalização. As cobranças são processadas pela AbacatePay. A criação do pedido ou o retorno da página de pagamento não equivalem à aprovação: acompanhe a situação em Minha conta › Minhas compras.',
          'Observe o prazo de pagamento informado na cobrança. Pedidos não pagos podem expirar e liberar o estoque reservado. Se houver pagamento sem a confirmação correspondente no site, entre em contato com o número do pedido.',
        ],
      },
      {
        titulo: '5. Entrega, frete e retirada',
        blocos: [
          'As modalidades disponíveis, seus valores e prazos são apresentados conforme o endereço e os produtos do pedido. Quando não houver modalidade de entrega disponível, é possível verificar a retirada na loja ou consultar o atendimento antes de comprar.',
          'A retirada de compras online é gratuita e exclusiva na unidade Matosinhos, de segunda a sexta, das 9h às 18h. A preparação é estimada em cerca de 40 minutos após a confirmação do pagamento, durante o horário de atendimento. Aguarde o aviso de pedido pronto antes de se deslocar.',
          'Peixes vivos são entregues apenas em São João del-Rei/MG ou retirados na loja. Não são enviados pelos Correios ou por transportadoras convencionais. Pedidos mistos com peixes seguem a mesma restrição.',
          'Consulte as políticas de entrega e de frete para as demais condições.',
        ],
      },
      {
        titulo: '6. Cancelamento, devolução e garantia',
        blocos: [
          'As opções de cancelamento disponíveis para o pedido aparecem em Minha conta › Minhas compras. Caso a ação não esteja disponível, solicite atendimento pelo WhatsApp; a indisponibilidade de uma ação automática não afasta os direitos do consumidor.',
          'Nas compras pela internet, o direito de arrependimento pode ser exercido em até 7 dias corridos do recebimento, conforme a legislação. A loja orientará sobre a devolução e a restituição dos valores devidos, sem prejuízo das garantias legais e dos direitos relativos a defeitos e avarias.',
          'Consulte a política de trocas e devoluções para os procedimentos de solicitação e as orientações sobre ocorrências com peixes ornamentais.',
        ],
      },
      {
        titulo: '7. Disponibilidade e alterações',
        blocos: [
          'O site pode passar por manutenção ou apresentar indisponibilidades temporárias. Se isso impedir o acompanhamento de uma compra ou o exercício de um direito, utilize o atendimento pelo WhatsApp.',
          'Atualizações destes termos não alteram retroativamente as condições das compras já realizadas e não afastam direitos assegurados pela legislação brasileira.',
        ],
      },
      {
        titulo: '8. Solução de dúvidas',
        texto: `${atendimento} Estas condições são regidas pela legislação brasileira, preservados os direitos do consumidor e o acesso aos órgãos de defesa do consumidor e ao Poder Judiciário.`,
      },
    ],
  },
}
