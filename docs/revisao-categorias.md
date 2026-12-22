# Revisão de Testes e Tratamento

Escopo: referências à antiga categoria e separação comercial de produtos. Não é
uma nova homologação de todos os pagamentos ou provedores externos.

| Área | Comportamento verificado |
|---|---|
| Categorias, ícones e descrições | Testes e Tratamento têm rótulos e explicações próprios; listas em ordem alfabética portuguesa |
| Home, menu desktop/celular e busca | Geram o endereço público `categoria=tratamento` |
| Loja e filtros | Nova URL funciona com categoria, água, preço, disponibilidade e paginação |
| Links salvos | Identificador e nomes antigos levam ao novo endereço, preservando filtros e histórico |
| Detalhe | Nome comercial e link da trilha usam Tratamento |
| Cadastro e edição | Testes não usam ficha de tratamento; acidificante e alcalinizante estão disponíveis |
| API | Aceita os dois identificadores no filtro; bloqueia novos testes em Tratamento e a conversão pela edição |
| Carrinho | Reconsulta produtos por ID e obtém os nomes e fichas atuais; não confia na categoria salva |
| Estoque e pedidos | Referências por ID preservadas; a migração não altera saldo, preço ou pedidos |
| Frete | Restrições por categoria continuam específicas de peixes; Testes e Tratamento seguem a logística do produto |
| Demonstração | Teste de pH é criado em Testes; condicionador em Tratamento |
| Banco existente | Migrações 39 e 40 criam as categorias e reclassificam os testes identificados pela ficha |

## Referências técnicas preservadas

`condicionadores` permanece na tabela, nos tipos de ficha e nos DTOs para manter os
cadastros e integrações. `teste_agua` permanece no esquema para ler dados antigos e
executar a migração 40, mas não é oferecido como tipo de Tratamento no formulário.
Os nomes antigos no mapa de ícones/glossário são compatibilidade; não geram novas
categorias. Arquivos SQL já aplicados e documentos históricos não foram reescritos.

Os testes usam banco descartável e Chromium local, sem pagamentos ou mensagens reais.
Há testes unitários de aliases, equivalência entre filtros da API, migração e bloqueio
de classificações incorretas, além de navegação em celular/desktop com busca, detalhe,
carrinho, recarga e voltar/avançar. A existência deste relatório não comprova deploy na VPS.

A ordenação é aplicada após reunir todas as páginas de categorias no frontend e
vale também para filtros e formulários administrativos. Na home, os destaques mantêm
o visual, mas seguem a mesma ordem. No celular, aparecem inicialmente as quatro
primeiras categorias; “Ver todas as categorias” revela as demais na sequência.
