# Documentação da Aquarilândia

Revisão de organização: 16/12/2026. Este índice distingue instruções para a loja em
operação de documentos que registram decisões e entregas anteriores.

## Operação atual

| Documento | Para quem / finalidade |
|---|---|
| [Operar a loja](operacao/loja.md) | Dona: catálogo, estoque, pedidos, atendimento e postagem |
| [Manutenção da VPS](operacao/manutencao.md) | Responsável técnico: atualização, migrações e verificações |
| [Catálogo de scripts](operacao/scripts.md) | Identificar quais comandos consultam, alteram dados ou chamam provedores |
| [Backup e restauração](../backend/docs/backup-producao.md) | Cópias locais, cópia externa manual e restauração isolada |
| [Banco e pagamentos reais](../backend/docs/producao-real.md) | Preparação de ambiente real e requisitos da integração |
| [Google Search Console](../backend/docs/busca-google.md) | DNS, sitemap, indexação e favicon |

Informações comerciais vigentes no código: entrega local por bairro em São João del-Rei;
retirada em Matosinhos; envio nacional elegível pelo Melhor Envio, limitado a Correios e
Jadlog; consulta de reposição pelo WhatsApp. Detalhes e limites no [guia da loja](operacao/loja.md).
Mudança comercial deve ser confirmada com a dona e refletida no código e na documentação.

## Referências técnicas e implantação inicial

- [Revisão das categorias Testes e Tratamento](revisao-categorias.md): URLs públicas, compatibilidade e classificação dos produtos.

- [API e convenções do backend](../backend/api.md): contém contratos por endpoint e trechos
  de planejamento. Considere o contexto/data de cada seção; não é um roteiro de comandos da VPS.
- [Transição de segurança de dezembro](../backend/docs/entrega-seguranca.md): migração 38,
  separação de papéis do banco e rotação. Aplicar apenas quando essa transição for necessária.
- [Guia de componentes](../frontend/STYLEGUIDE.md) e [mocks do frontend](../frontend/src/mocks/LEIA-ME.md).
- [Testes do backend](../backend/testes/README.md) e [instruções locais do projeto](../README.md).
- [Limpeza confirmada de 16/12/2026](limpeza-confirmada-2026-12-16.md): escopo, arquivos retirados e materiais preservados.
- [Busca do cabeçalho](otimizacao-busca.md): pausa na digitação, cancelamento e reutilização de categorias.
- [Carregamento do montador](otimizacao-montador.md): fichas em lote e redução de consultas.

## Histórico e material acadêmico

Os documentos abaixo permanecem nos caminhos originais para preservar referências.
Não foram movidos nem apagados. Um contrato datado pode continuar válido, mas um comando
de preparação antigo não deve ser reaplicado automaticamente à loja existente.

| Conjunto | Conteúdo e limite |
|---|---|
| [PDF acadêmico versionado](Documentacao_Aquarilandia.pdf) | Relatório e apêndice; fotografia da entrega acadêmica, sem atualização automática |
| [Fontes](fontes/) e [ferramentas de geração](ferramentas/README.md) | Edição e composição do PDF |
| [Visuais](visuais/) e [protótipo](prototipo-v4.html) | Evidências de projeto, não telas atuais do sistema |
| [Planejamento do backend](../backend/docs/historico-planejamento-backend-2026-11-23.md) | Estudos, propostas e decisões consolidados em novembro |
| [Decisões do backend](../backend/docs/decisoes.md) | Motivos e datas; atualizações devem indicar o que substituíram |
| [Incrementos e revisões do backend](../backend/docs/) | Estoque, imagem, segurança, homologação e contratos de versões específicas |
| [Ciclos do frontend](../frontend/docs/) | Evolução da integração; referências a mocks podem descrever fases superadas |
| [Primeira instalação da VPS](../backend/docs/deploy.md) | Roteiro original com hipóteses e demonstração; não usar como atualização de rotina |
| [Demonstração Render/Vercel](deploy-render-vercel.md) | Alternativa acadêmica; não descreve a instalação HostGator atual |
| [Logística inicial](../backend/docs/entrega-logistica-2026-11-17.md) | Contrato inicial e evolução, com diferenças entre tabela legada e Melhor Envio |

## Manter estes documentos

Ao mudar um fluxo ou configuração, atualize o roteiro atual afetado e registre a data.
Preserve o contexto dos resultados antigos: teste de outra versão não comprova a versão nova.
Não publique senhas, tokens, dumps, arquivos privados de ambiente ou backups. Não crie
links para arquivos ausentes; identifique fontes históricas indisponíveis como tal.
