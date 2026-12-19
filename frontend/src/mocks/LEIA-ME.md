# Mocks e configuração de demonstração

Revisado em 16/12/2026. A aplicação comercial usa a API real. Esta pasta contém
um catálogo de demonstração ainda utilizado e configuração de lembretes.
**Não apagar o diretório inteiro por presumir que tudo é código morto.**

## Consumidores atuais

| Arquivo | Uso atual | Referências |
|---|---|---|
| `catalogo-api.js` | Catálogo e operações administrativas fictícias, em memória, somente com `VITE_CATALOGO_MOCK=true`. | Imports dinâmicos de `services/catalogo.js` e `services/admin.js`; testes de catálogo/montagem. |
| `avaliacoes.js` | `LEMBRETE_EXEMPLO` define os intervalos do lembrete no navegador. O comentário antigo sobre persistência não descreve mais o fluxo inteiro. | `services/avaliacoes.js`; as avaliações reais são persistidas na API. |

A flag de catálogo é desligada por padrão e só deve ser ligada em ambiente de
visualização/demonstração. Não muda permissões do backend, não cria produtos reais,
não movimenta estoque da loja e não substitui testes de compra. O helper `simularRede`
é utilizado pelo mock de catálogo; não deve ser removido por causa da retirada do antigo Avise-me.

## Arquivos legados retirados na limpeza de 16/12/2026

| Arquivo | Contexto anterior |
|---|---|
| `catalogo.js` | Estoque ilustrativo usado antes da integração atual. |
| `conta.js` | Usuário, endereços e admin de exemplo. |
| `pedidos.js` | Compras ilustrativas. |
| `frete.js` | Preço e regras fictícias de frete. |
| `avaliacoes-produto.js` | Chaves de avaliações locais do protótipo; o fluxo atual consulta a API. |

Os cinco arquivos acima não tinham consumidores no aplicativo, testes ou configuração
atual. Foram removidos após nova conferência de referências, com cópia externa de
segurança. Seus nomes são mantidos aqui apenas para explicar os documentos históricos;
não são alternativas à API. `catalogo-api.js` e `avaliacoes.js` permanecem em uso.

## Reposição de itens esgotados

O antigo serviço `aviseMe`, que apenas simulava uma espera, foi removido. O fluxo
publicado é **Consultar reposição**: o modal prepara uma mensagem de WhatsApp com
nome/código do item, e o cliente a envia ao atendimento. Não há inscrição de e-mail
nem aviso automático. Veja [operação da loja](../../../docs/operacao/loja.md).
