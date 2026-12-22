# Operar a loja

Referência atual em 22/12/2026. Site: https://aquarilandia.com.br.
Este guia é para a dona/equipe; manutenção do servidor fica com o responsável técnico.

## Acesso

Entre com a conta administrativa e confira o acesso ao painel. Guarde a senha em local
privado. A recuperação usa o e-mail cadastrado: confirme que a dona consegue acessar essa
caixa postal. Se perder o acesso, procure o responsável técnico; não compartilhe senha no chat.

## Catálogo e estoque

1. Cadastre nome, categoria, preço, descrição, foto e ficha técnica, quando exigida.
   Informe em **Estoque inicial** quantas unidades estão disponíveis. Pode deixar zero e
   registrar a entrada depois; quantidades positivas geram uma entrada no histórico junto com o cadastro.
2. Para novas entradas ou correções, use o painel de estoque. Na edição do produto,
   **Estoque deste produto** abre esse painel com a busca preenchida. Editar preço/ficha não altera o saldo.
3. Para envio nacional, abra a edição do produto e preencha **Embalagem e envio** com
   peso em gramas, dimensões em centímetros e prazo de preparação. Use dados reais da unidade
   pronta para transporte e habilite envio convencional somente quando adequado ao produto.
4. Confira o item na loja e simule a entrega antes de divulgar. Desative os produtos de teste.

**Testes:** cadastre testes de pH, amônia, nitrito e outros parâmetros nesta categoria.
Informe na descrição o parâmetro medido, a apresentação e as informações do fabricante.
Essa categoria não exige ficha técnica especializada.

**Tratamento:** reúne condicionadores, medicamentos, acidificantes e alcalinizantes.
O endereço público dessa categoria é `/loja?categoria=tratamento`.
Escolha o tipo de tratamento e preencha a ficha do produto. Os produtos já vinculados
à antiga categoria “Condicionadores e medicamentos” permanecem com seus códigos,
preços, estoque e fichas. A migração 40 move para Testes os produtos cuja ficha antiga
identificava explicitamente `teste_agua`, inclusive os inativos. A ficha antiga permanece
armazenada para preservação dos dados. A alteração não classifica produtos pelo nome.

O carrinho não reserva unidades. O pedido reserva/baixa o estoque ao ser criado;
cancelamento ou expiração devolve as unidades conforme as regras do sistema.
Não reponha manualmente uma quantidade já devolvida pelo cancelamento.

### Produto esgotado

O botão **Consultar reposição** abre o WhatsApp da loja com nome e código do produto.
O cliente precisa enviar a mensagem para iniciar o atendimento. Não há cadastro de e-mail,
lista de espera ou disparo automático de reposição nesse fluxo. A loja responde à consulta.

## Entrega e retirada

- **Entrega local:** São João del-Rei/MG, calculada por bairro, por pedido, conforme a
  tabela Aquarilândia Centro recebida em 16/12/2026. Prazo informado: até dois dias úteis;
  entregas de segunda a sexta. Preços estão em `backend/src/modulos/vendas/frete.local.ts`.
- **Água Limpa e São Pedro:** sem preço aprovado. O site orienta consultar a loja ou retirar;
  isso não significa frete gratuito. Distritos e localidades sem tarifa também precisam de atendimento.
- **Retirada:** gratuita, exclusivamente no Centro, Rua Antônio Rocha, 27,
  de segunda a sexta, das 9h às 18h. Preparação estimada em cerca de 40 minutos após
  pagamento, durante o atendimento. O cliente deve aguardar o aviso de pedido pronto.
- **Envio nacional:** cotação pelo Melhor Envio quando produto, embalagem e destino forem
  elegíveis; somente opções de Correios e Jadlog. A modalidade disponível pode variar por CEP.
  Peixes vivos não são enviados a outras cidades; retirada pode ser escolhida por clientes de fora.

A origem da postagem nacional também é o Centro, CEP 36307-304. Na VPS, mantenha
`MELHOR_ENVIO_CEP_ORIGEM=36307304` em `.env.producao` antes de recriar a aplicação.
O atendimento por WhatsApp é **(32) 99956-2359**. Pedidos antigos preservam a unidade registrada.

## Pedidos e pagamentos

Consulte o painel regularmente. Confira os dados do pedido e o status de pagamento antes
de separar/despachar. O pagamento é confirmado pela integração com a AbacatePay, não por
um comprovante enviado pelo cliente. Pedidos antigos preservam os preços e o frete registrados.

1. Pagamento confirmado: iniciar a preparação.
2. Retirada: marcar pronto para retirada apenas quando o pedido estiver disponível na unidade.
3. Entrega: marcar enviado quando houver despacho; informar o rastreio quando exigido.
4. Marcar entregue depois da conclusão efetiva.

Há avisos de pagamento confirmado, envio, pronto para retirada, entrega e cancelamento
nos estados previstos pelo sistema. Falhas de e-mail não desfazem o pedido; avisos são
repetidos pela fila, com limite de tentativas. Em caso de falha persistente, comunicar o
cliente pelo atendimento e acionar o responsável técnico. Não prometer e-mail para toda edição.

Cancelamentos e reembolsos devem ser acompanhados no site e no provedor. Um estorno pode
ficar pendente por saldo ou processamento. Não marcar uma devolução como concluída sem
confirmação e não devolver estoque duas vezes.

## Postar pelos Correios ou Jadlog

O site calcula e cobra o frete, mas não compra nem imprime etiquetas automaticamente.
Após a confirmação do pagamento, a equipe deve usar a conta do Melhor Envio para providenciar
a etiqueta da modalidade escolhida, conferir os volumes/peso/dimensões e postar no ponto
aceito para aquele serviço. Etiqueta de Jadlog não deve ser presumida como aceita nos Correios.
Confirme o ponto de postagem disponível para o serviço contratado antes de despachar.

Se a embalagem real diferir da cadastrada ou a cotação/etiqueta apresentar divergência,
pare e resolva com o atendimento técnico antes de postar. Não substitua silenciosamente o
serviço pago pelo cliente. Cadastre o rastreio no pedido e acompanhe a entrega.

## Rotina de entrega do sistema

- Dona confirma acesso ao painel e à caixa de e-mail de recuperação.
- Catálogo real, saldo, embalagem e condições de venda são conferidos pela loja.
- Equipe aprende a preparar, liberar retirada, despachar, cancelar e acompanhar estornos.
- Responsável técnico e rotina de cópia externa do backup são combinados explicitamente.
- Dados de contato, endereços, horários e textos comerciais são aprovados pela dona.

Backups locais automáticos não substituem uma cópia fora da VPS. O pacote contém dados
e credenciais: o responsável técnico deve armazená-lo de forma protegida, conforme o
[roteiro de backup](../../backend/docs/backup-producao.md).
