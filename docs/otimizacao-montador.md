# Carregamento do montador de aquários

O montador solicita a ficha técnica junto com cada página de produtos por meio de
`GET /api/produtos?categoria=...&limite=100&incluir_ficha=true`. A listagem comum
continua sem ficha; as duas formas usam a mesma projeção de campos públicos do detalhe.
As fichas são consultadas depois de selecionar a página, sem uma chamada HTTP ou
uma consulta SQL separada para cada produto.

As categorias são carregadas uma vez e compartilhadas entre os sete grupos de
produtos. Os peixes já trazem a ficha na listagem. Com uma página de categorias,
o carregador faz nove requisições: uma de categorias, sete de produtos e uma de
peixes. Antes, eram quinze requisições iniciais mais duas por produto completado
(detalhe e categorias), considerando também uma página de categorias.
As consultas independentes do cabeçalho da página não entram nessa contagem.

Preserva os sete grupos, a ordenação por nome, os primeiros 100 itens de cada
grupo, preços em centavos e produtos sem ficha ou esgotados. As regras de
compatibilidade, os cálculos, o visual e o progresso salvo continuam iguais.
Não há cache de preços nem alteração no banco. Se uma listagem falhar, a tela
oferece nova tentativa e mantém as escolhas salvas.

## Verificação e publicação

Os testes comparam todas as onze fichas públicas da API com os detalhes, incluindo
nulos, ficha ausente, categoria incompatível, produto inativo, filtros e paginação.
Também verificam uma única consulta SQL por página com ficha. O carregador tem
teste de contagem de requisições e equivalência com o detalhe.

Os testes de navegador usam Chromium e banco descartável para conferir celular,
desktop, totais, avisos, progresso salvo e ausência de chamadas de detalhe por
produto. Safari/WebKit não foi executado nesta alteração.

Resultados locais: 133 testes do frontend, 1.485 do backend e 98 de integração
do catálogo aprovados. Seis cenários de navegador do montador/guia passaram,
incluindo toque e as larguras de 320 e 1440 px. A suíte do backend passou com um
arquivo por vez, após timeouts de inicialização na execução concorrente.
A varredura adicional de todas as páginas públicas nos dois temas excedeu seu
limite de 120 segundos durante a execução simultânea das suítes; ela não é
contabilizada como aprovada nesta entrega. O teste unitário mede as nove consultas
de uma execução do carregador; no Vite, o StrictMode pode executar o efeito duas vezes.

Publicar frontend e backend juntos pelo build normal do Compose. Não exige
migração nem alteração de `.env.producao`. Faça a publicação apenas depois de
concluir as verificações; este documento não comprova que houve deploy na VPS.

## Botão de Libras e janelas do site

O lançador do VLibras usa um z-index muito alto dentro de Shadow DOM. Seu elemento
externo `#vlibras-access-wrapper` fica agora na camada flutuante do site, abaixo
dos modais e gavetas. Isso impede que seja desenhado sobre valores e controles
da lista. Ao fechar as janelas, o botão continua disponível na lateral.

O teste de navegador reproduz a estrutura do lançador 7.12.2 sem carregar o avatar
ou acessar o provedor. Verifica a sobreposição por captura de pixels, a remoção de
itens por toque, a confirmação de recomeço e o retorno do botão após fechar, em
320, 390 e 1440 px, incluindo tema escuro. Um controle positivo desativa a regra
temporariamente no navegador de teste e confirma a reprodução da sobreposição.
