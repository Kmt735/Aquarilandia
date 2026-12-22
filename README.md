# Aquarilândia

Loja de aquarismo com catálogo, conta de cliente, carrinho, pagamento e painel administrativo.
Frontend React/JavaScript + Vite + Tailwind/Radix; backend Node.js 22 + TypeScript/Express;
PostgreSQL 17 e Caddy no Docker. Produção: https://aquarilandia.com.br.

## Documentação

- **[Índice da documentação](docs/README.md)**: separa operação atual, contratos técnicos e histórico acadêmico.
- **[Operar a loja](docs/operacao/loja.md)**: catálogo, estoque, pedidos, reposição e postagem; destinado à dona.
- **[Manutenção da VPS](docs/operacao/manutencao.md)**: atualizar a instalação existente e conferir o resultado.
- **[Catálogo de scripts](docs/operacao/scripts.md)**: finalidade, ambiente e efeitos de cada script.
- **[PDF acadêmico versionado](docs/Documentacao_Aquarilandia.pdf)**: relatório e apêndice técnico, como registro da entrega acadêmica.
- [Fontes editáveis](docs/fontes/) e [geração do PDF](docs/ferramentas/README.md).

O PDF e os relatórios datados registram o estado observado em suas datas; não substituem
os roteiros de operação atual. Os documentos atuais não certificam, por si, que uma configuração
foi aplicada em um servidor: conferir o commit e os serviços após cada publicação.

```text
Aquarilandia/
├── frontend/       React + Vite, componentes, páginas e testes de navegador
├── backend/        API, migrações SQL, scripts, testes e contratos técnicos
└── docs/           índice, operação atual e entregáveis acadêmicos
```

## Desenvolvimento local

Use **Node 22**, npm, Docker e Compose. Instale as dependências separadamente em
`backend/` e `frontend/`; não há instalação npm ou workspace na raiz.
Ao trocar a versão principal do Node, reinstale as dependências de cada aplicativo para
não reaproveitar módulos nativos compilados para outra versão.

No backend, para uma **primeira instalação local**:

```bash
cd backend
npm ci
cp .env.example .env
npm run db:up
npm run dev
```

Confira privadamente a configuração do banco no `.env` antes de iniciar. O Compose de
desenvolvimento publica o PostgreSQL na porta 5432; verifique conflitos com outro banco local.
O bootstrap de volume vazio executa todos os arquivos de `db/init/`, incluindo as migrações
atuais. Para uma base existente, identifique as migrações necessárias antes de alterar o banco;
não use reset como atualização. Nunca substitua um `.env` existente pelo modelo.

Para a separação em **Testes** e **Tratamento** num banco local já existente, faça
um backup e aplique a migração 39. De dentro de `backend/`, com o banco local ativo:

```bash
docker compose exec -T db sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/init/39_categorias_testes_tratamento.sql
docker compose exec -T db sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/init/40_reclassificar_testes_agua.sql
```

Reinicie o backend se ele não estiver em modo de observação e recarregue o navegador
para consultar novamente as categorias. Esse comando é do ambiente local; a atualização
da VPS segue o [roteiro de manutenção](docs/operacao/manutencao.md).

Em outro terminal:

```bash
cd frontend
npm ci
npm run dev
```

Abra http://localhost:5173. A API usa http://localhost:3333/api e o Vite encaminha `/api`.
Iniciar só o Vite não inicia o backend nem o banco. Uma listagem vazia com HTTP 200 pode ser
um catálogo válido sem produtos: o seed cria categorias, mas não produtos ou estoque fictício.

### Demonstração

- [Demo local isolada com admin, catálogo e estoque reais](backend/docs/demo-admin-2026-11-19.md).
- Para apenas visualizar um catálogo fictício, configure `VITE_CATALOGO_MOCK=true` no
  `.env.local` do frontend e reinicie o Vite. Preserve outras variáveis já existentes nesse arquivo.
  A flag é desligada por padrão; veja [quais mocks ainda são usados](frontend/src/mocks/LEIA-ME.md).
- Demonstração não habilita venda real. Não ligue flags de mock/simulação na loja publicada.

## Verificações

Frontend: `npm run lint`, `npm test` e `npm run build` dentro de `frontend/`.
Backend: `npm run typecheck`, `npm test` e `npm run build` dentro de `backend/`.
[Escopos e pré-requisitos dos testes de API](backend/testes/README.md).

Para testes de integração/E2E, use **PostgreSQL descartável**, nunca produção nem o banco de
desenvolvimento com dados reais. As fixtures criam e removem schemas e simulam provedores externos.

A suíte mobile usa Playwright/Chromium em 320×568 e 360×800, e WebKit com perfil de iPhone.
Com os navegadores e as dependências já instalados:

```bash
cd frontend
TEST_DATABASE_URL='postgres://usuario:senha@127.0.0.1:PORTA/banco_descartavel' npm run test:mobile
```

Se os navegadores não estiverem instalados, a instalação é uma etapa separada que faz download:
`npx playwright install --with-deps chromium webkit`. Não executá-la como efeito colateral de
uma auditoria somente leitura. Screenshots e traces de falhas ficam em `frontend/test-results/mobile`.
Emulação não substitui teste em aparelhos físicos; configuração de uma suíte não comprova sua execução.

## Contratos e organização

- [Referência da API e convenções](backend/api.md).
- [Decisões datadas do backend](backend/docs/decisoes.md).
- [Guia visual e componentes](frontend/STYLEGUIDE.md).
- Backend segue majoritariamente routes → controller → service → repository por domínio.
- Frontend usa components/{atoms,molecules,organisms,templates,ui}, pages, context, hooks,
  services, data, lib e utils. Dados de catálogo exibidos vêm da API, salvo demo explícita.

Para atualização em produção, use o [roteiro de manutenção](docs/operacao/manutencao.md).
Migrações aplicadas, pedidos, snapshots, volumes e arquivos privados de ambiente devem ser preservados.
