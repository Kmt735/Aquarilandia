# Busca do cabeçalho

A busca aguarda 300 ms sem alterações no texto antes de consultar o catálogo.
Quando o cliente muda o termo ou fecha o painel, o navegador cancela a consulta
anterior e ignora respostas atrasadas. Esse cancelamento não desfaz uma consulta
que o servidor já tenha executado.

Cada abertura do painel mantém sua própria lista de categorias por até um minuto.
A lista é compartilhada com a consulta de produtos, evitando pedir as categorias
duas vezes. No catálogo de teste com uma página de categorias, a primeira busca
faz três requisições: categorias, produtos e peixes. As seguintes fazem duas,
até expirar a lista. Catálogos com mais categorias podem exigir outras páginas.
Preços e produtos continuam sendo consultados a cada busca.

Sem texto, o painel mostra quatro atalhos sem consultar o catálogo. Falhas permitem
tentar novamente; categorias cuja consulta falhou ou foi cancelada não são guardadas.

## Verificação

- Testes unitários: validade e isolamento das categorias, repetição após erro,
  cancelamento, paginação, preços em centavos e prioridade da ficha de peixe.
- Testes de navegador com banco local isolado: digitação em telas de 320 e
  1440 px, teclado, respostas atrasadas, fechamento do painel e repetição após falha.
- Regressão do catálogo e da busca em tela baixa; menu por toque verificado em
  largura de celular.

Os testes usam dados locais e não enviam pagamentos, e-mails ou pedidos reais.
Os testes de navegador foram executados em Chromium; não comprovam Safari/WebKit.
