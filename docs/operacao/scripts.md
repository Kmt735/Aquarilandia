# Catálogo de scripts

Revisado por leitura do código em 16/12/2026. Os comandos abaixo são referências,
não uma autorização para executá-los em produção. Estar nesta lista ou passar no
typecheck não comprova que um script foi executado com sucesso no ambiente atual.

Use Node 22 e as dependências do backend instaladas. Comandos npm e Python desta
tabela partem de `backend/`, salvo indicação diferente. Variáveis e credenciais ficam
no ambiente privado; não copie valores para argumentos, documentação ou histórico do shell.

## Banco e operação

| Arquivo / entrada | Efeito e pré-requisitos | Uso |
|---|---|---|
| [aplicar-schema.ts](../../backend/scripts/aplicar-schema.ts) — `npm run db:schema` | Cria o esquema inteiro em banco vazio, com `DATABASE_URL` no ambiente; recusa catálogo existente. Escreve DDL/dados de referência. | Inicialização explícita de banco vazio; não atualiza banco com dados. O Compose também faz bootstrap em volume vazio. |
| [operacao_producao.py](../../backend/scripts/operacao_producao.py) — `sudo python3 scripts/operacao_producao.py verificar` | Lê o arquivo privado e consulta o registro de migrações via serviço `db`. Não mostra segredos. | Conferência na VPS com ambiente regular e permissão 600; Docker e banco precisam estar ativos. |
| Mesmo script — ação `migrar` | Verifica checksums, aplica DDL novo e ajusta grants do papel restrito já configurado. Requer backup e esquema conhecido. | Atualização que inclui SQL. Usar antes da nova app, conforme [manutenção](manutencao.md). |
| Mesmo script — `migrar --adotar-existente` | Registra arquivos antigos após conferir colunas essenciais; é adoção explícita de base existente. | Transição de banco sem ledger, não rotina de todo deploy. Conferir [transição de segurança](../../backend/docs/entrega-seguranca.md). |
| Mesmo script — `restringir-banco` | Cria/prepara papel de execução, testa conexão e atualiza `DATABASE_URL` no arquivo privado. | Preparação de ambiente. Não confundir com a senha da administradora do site. |
| Mesmo script — `rotacionar-admin` | Troca senha administrativa do PostgreSQL e atualiza o arquivo privado. | Somente depois de a app em execução usar o papel restrito. Não redefine o login da dona; exige backup atualizado. |
| [backup-producao.sh](../../backend/scripts/backup-producao.sh) — cópia instalada em `/usr/local/sbin/aquarilandia-backup` | Exporta banco, imagens e configuração; escreve pacote/checksums e aplica retenção local. Não envia cópia externa. | Backup na VPS, com caminhos/donos/permissões próprios; [instalação, cópia e restauração](../../backend/docs/backup-producao.md). |
| [limpar-imagens.ts](../../backend/scripts/limpar-imagens.ts) — `npm run imagens:limpar` | Consulta referências no banco e pode apagar imagens órfãs antigas e temporários no armazenamento gerenciado. | Manutenção controlada; conferir `DATABASE_URL`, `IMAGENS_DIR`, backup e [contrato de imagens](../../backend/docs/imagem-principal-2026-11-14.md). Não é só uma consulta. |

O script de backup instalado no host não se atualiza só com `git pull`. Sua substituição
deve seguir o roteiro de backup. O timer também deve ser conferido no host.

## Wrappers de migrações específicas

São preservados por compatibilidade com incrementos antigos; não substituem o runner de
migrações da VPS. Todos escrevem no banco, mesmo quando reaplicar resulta em nenhuma mudança.
Identifique exatamente o esquema, usuário e ambiente antes de executar.

| Arquivo / comando | Escopo |
|---|---|
| [migrar-estoque.ts](../../backend/scripts/migrar-estoque.ts) — `npm run db:migrar-estoque` | Somente SQL 30 e 31, com locks/transação e conciliação do histórico legado. |
| [migrar-imagens.ts](../../backend/scripts/migrar-imagens.ts) — `npm run db:migrar-imagens` | Somente SQL 32 de imagem principal. |
| [migrar-consultas-estoque.ts](../../backend/scripts/migrar-consultas-estoque.ts) — `npm run db:migrar-consultas-estoque` | Somente SQL 33 de índice; criação pode bloquear escritas. |
| [migrar-pagamentos-cartao.ts](../../backend/scripts/migrar-pagamentos-cartao.ts) — `npm run db:migrar-pagamentos-cartao` | Somente SQL 36 de checkout de cartão. |

Não renumere nem altere migrações já aplicadas. Nunca use `db:reset` ou remoção de volume
como alternativa a uma migração. Uma cópia do banco usada para testar esses scripts deve
ser descartável e isolada dos dados reais.

## Cadastro e demonstração

| Arquivo / entrada | Efeito e limite |
|---|---|
| [criar-admin.ts](../../backend/scripts/criar-admin.ts) — `npm run criar-admin` | Cria uma conta administrativa no banco selecionado. A senha pode vir de `SENHA_ADMIN`, sem aparecer nos argumentos. Não é um comando de redefinição da senha de conta existente. |
| [dados-demo.ts](../../backend/scripts/dados-demo.ts) — execução explícita com tsx | Cadastra dados e pode exercitar pedidos/pagamentos pelo ambiente indicado. Bloqueado em produção comercial; usar apenas demo explicitamente isolada, sem chaves reais. |
| [demo-local.mjs](../../backend/scripts/demo-local.mjs) — `node scripts/demo-local.mjs preparar`, `iniciar` ou `parar` | Cria/usa um banco Docker exclusivo e dados de demonstração, compila e inicia serviços. O launcher bloqueia fluxos financeiros/e-mail. Ação `parar` para somente o banco identificado da demo. [Roteiro completo](../../backend/docs/demo-admin-2026-11-19.md). |
| [gateway-dev.ts](../../backend/scripts/gateway-dev.ts) | Prova que chama a AbacatePay, cria cobranças e exercita simulação/estorno; tem IDs fixos de demonstração e recusa NODE_ENV de produção. Executar somente com chave e conta de teste confirmadas, nunca em auditoria sem chamadas externas. Não confundir com um teste unitário. |

O package.json não contém uma entrada npm para `dados-demo.ts`: o uso é documentado em
[apresentação local](../../backend/docs/apresentacao-local.md) e nos roteiros de demonstração.
Esse texto histórico não autoriza apontar o script para a loja real.

## Variantes das logos do frontend

[otimizar-logos.mjs](../../frontend/scripts/otimizar-logos.mjs), executado da raiz com
`node frontend/scripts/otimizar-logos.mjs`, recria as quatro variantes WebP das logos
clara/escura, com 96 e 192 pixels de altura. Usa o Sharp já declarado no backend;
requer suas dependências instaladas e não baixa pacotes. Não altera os PNGs originais.

As imagens menores preservam o desenho e a transparência e usam codificação WebP
sem perdas após o redimensionamento. `LogoCompleto.jsx` seleciona a variante conforme
a densidade da tela, mantendo o tamanho visual do rodapé e a troca claro/escuro.
O build do frontend usa os WebPs versionados: não executa esse gerador nem depende
de instalar o Sharp no frontend. Após mudar a marca, regenere e confira os dois temas.

Na otimização, os dois PNGs emitidos anteriormente somavam 1.003.727 bytes; as quatro
variantes somam 69.070 bytes (redução de 93,12% nesse conjunto distribuído).
Isso não é uma redução de 93% em todas as requisições do site ou no JavaScript.

## Scripts de documentação

Os geradores em `docs/ferramentas/` criam visuais/PDF acadêmico e podem substituir esses
artefatos. Têm dependências próprias e instruções no [guia de geração](../ferramentas/README.md).
Não instalam nem atualizam o sistema da VPS. Não foram executados como parte desta revisão.
