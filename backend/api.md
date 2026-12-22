# Convenções da API — Aquarilândia

Documento de referência para os dois devs do backend. **Leia antes de abrir um PR.**

**Leitura atual:** [índice da documentação](../docs/README.md), [operação da loja](../docs/operacao/loja.md)
e [manutenção da VPS](../docs/operacao/manutencao.md). Este arquivo reúne convenções,
contratos por endpoint e propostas históricas; leia os títulos/datas e confira os handlers
atuais antes de usar exemplos antigos como contrato global. O PDF original
`API_Aquarilandia_Rotas.pdf`, citado como fonte histórica, não é distribuído no repositório.

Entrega atual: [guia da loja](../docs/operacao/loja.md#entrega-e-retirada).
[Contrato inicial de logística](docs/entrega-logistica-2026-11-17.md) preservado como histórico.

Atualização de segurança de 17/11/2026: [contratos alterados, reconciliação e preparação do deploy](docs/correcoes-pre-deploy-2026-11-17.md).
Se precisar fugir de alguma regra, combine antes e atualize este arquivo no mesmo PR.

| Domínio | Dono | Pasta | Prefixo de rota | Tabelas |
|---|---|---|---|---|
| Autenticação | Celio | `src/modulos/auth/` | `/api/auth` | `sessoes`, `tokens_recuperacao_senha` |
| Clientes | Celio | `src/modulos/clientes/` | `/api/clientes` | `clientes` (inclui admins), `enderecos_cliente` |
| Vendas | Celio | `src/modulos/vendas/` | `/api/vendas`, `/api/frete` | `vendas`, `itens_venda`, `historico_status_venda` |
| Pagamentos | Celio | `src/modulos/pagamentos/` | `/api/pagamentos`, `/api/vendas/:id/pagamentos` | `pagamentos`, `eventos_webhook` |
| Orçamentos *(já existe)* | Celio | `src/modulos/orcamentos/` | `/api/orcamentos` | `orcamentos` |
| Catálogo | Dev 2 | `src/modulos/catalogo/` | `/api/categorias`, `/api/produtos`, `/api/peixes`, `/api/servicos` | `categorias`, `produtos` e as tabelas de detalhe (`peixes`, `aquarios`, `filtros`...) |
| Estoque | Dev 2 | `src/modulos/estoque/` | `/api/estoque` | `movimentacoes_estoque` e a coluna `produtos.estoque` |

> Regra de ouro: **cada um só mexe na própria pasta, nas próprias rotas e nas próprias tabelas.**
> Arquivos compartilhados (lista na seção 9) só mudam em PR pequeno e separado, avisando o outro.

---

## 1. Estrutura de pastas

Organizamos **por domínio (módulo)**, não por camada. Assim cada dev trabalha numa pasta diferente e o Git quase nunca dá conflito.

```
backend/src/
├── app.ts                  # compartilhado
├── server.ts               # compartilhado
├── config/                 # compartilhado (env.ts, db.ts)
├── middlewares/            # compartilhado (errorHandler.ts...)
├── utils/                  # compartilhado (AppError.ts, transacao.ts, validacao.ts...)
├── types/index.ts          # compartilhado — só tipos usados por MAIS de um módulo
├── routes/index.ts         # compartilhado — só monta os routers dos módulos
└── modulos/
    ├── clientes/
    │   ├── cliente.routes.ts
    │   ├── cliente.controller.ts
    │   ├── cliente.service.ts
    │   ├── cliente.repository.ts
    │   └── cliente.types.ts
    ├── auth/
    ├── vendas/
    ├── pagamentos/
    ├── orcamentos/
    ├── catalogo/
    └── estoque/
```

**Migração:** hoje `catalogo` e `orcamento` estão em `src/controllers`, `src/services` e `src/routes`.
Cada dono move o seu módulo para `src/modulos/` no primeiro PR que mexer nele. Não mover o módulo do outro.

### Camadas (o que vai em cada arquivo)

| Arquivo | Responsabilidade | Não pode |
|---|---|---|
| `*.routes.ts` | Mapear método + caminho → função do controller | Ter lógica |
| `*.controller.ts` | Ler `req` (params, query, body), chamar o service, escolher o status e responder | Acessar o banco, ter regra de negócio |
| `*.service.ts` | Regras de negócio, validação, orquestrar transações, chamar outros services | Usar `req`/`res` |
| `*.repository.ts` | SQL. Única camada que importa `db` | Ter regra de negócio, lançar erro de validação |
| `*.types.ts` | Interfaces e tipos do módulo | — |

Fluxo: `routes → controller → service → repository → banco`. Nunca pular camada.

---

## 2. Nomes

O código é **em português, sem acento** (igual ao que já existe). Termos técnicos consagrados ficam em inglês (`routes`, `controller`, `service`, `repository`, `id`, `slug`).

### Arquivos
- `<recurso no singular>.<camada>.ts` → `cliente.service.ts`, `venda.repository.ts`, `movimentacao.types.ts`
- Pasta do módulo no **plural**: `modulos/clientes/`, `modulos/vendas/`
- Classes em PascalCase com nome igual ao arquivo: `utils/AppError.ts`

### Exports
Cada camada exporta **um objeto** com o nome `<recurso><Camada>`:

```ts
export const clienteRoutes = Router()
export const clienteController = { ... }
export const clienteService = { ... }
export const clienteRepository = { ... }
```

### Funções — use sempre estes verbos

| Ação | Controller / Service | Repository |
|---|---|---|
| Listar vários | `listar(filtros)` | `listar(filtros)` |
| Buscar um | `buscarPorId(id)` | `buscarPorId(id)` |
| Buscar por outro campo | `buscarPorEmail(email)`, `buscarPorSlug(slug)` | idem |
| Criar | `criar(dados)` | `inserir(dados)` |
| Atualizar | `atualizar(id, dados)` | `atualizar(id, dados)` |
| Remover | `remover(id)` | `desativar(id)` ou `excluir(id)` |
| Ações de negócio | verbo no infinitivo: `cancelar`, `finalizar`, `registrarEntrada`, `baixarParaVenda` | — |

- Funções e variáveis: `camelCase`. Booleans começam com `e`/`tem`/`pode` quando ajudar: `emEstoque`, `temDesconto`, `podeCancelar`.
- Constantes de módulo: `camelCase` também (`opcoesServico`). `UPPER_CASE` só para valores vindos de env.
- Tipos e interfaces: `PascalCase`, singular.

### Tipos — padrão por entidade

```ts
export interface Cliente {               // como sai da API
  id: number
  nome: string
  email: string | null
  criadoEm: string
  atualizadoEm: string
}

export type NovoCliente = Pick<Cliente, 'nome' | 'email'>   // body do POST
export type AtualizacaoCliente = Partial<NovoCliente>        // body do PATCH
export interface FiltrosCliente { busca?: string; pagina: number; limite: number }
```

`Novo<Entidade>`, `Atualizacao<Entidade>`, `Filtros<Entidade>` — sempre esses prefixos.

---

## 3. Rotas (URLs)

- Tudo sob `/api`.
- Recursos no **plural**, minúsculo, sem acento, `kebab-case`: `/clientes`, `/itens-venda`, `/estoque/movimentacoes`.
- Parâmetro de rota sempre `:id` (ou `:slug`). Em sub-recurso, nomeie: `/vendas/:id/itens/:itemId`.
- Query string em `camelCase`: `?categoria=filtros&precoMax=10000&pagina=2`.
- Ações que não são CRUD viram `POST` em sub-caminho com verbo: `POST /vendas/:id/cancelar`.

| Método | Caminho | Uso | Sucesso |
|---|---|---|---|
| `GET` | `/clientes` | Listar (com filtros/paginação) | `200` |
| `GET` | `/clientes/:id` | Buscar um | `200` |
| `POST` | `/clientes` | Criar | `201` + objeto criado |
| `PATCH` | `/clientes/:id` | Atualizar parcialmente | `200` + objeto atualizado |
| `DELETE` | `/clientes/:id` | Remover (soft delete) | `204` sem corpo |

Exceções: endereços do cliente são excluídos de verdade (dado pessoal); a venda guarda cópia do endereço de entrega.
Categorias também são excluídas de verdade, somente quando não há nenhum produto vinculado (ativo ou inativo).

Atualização parcial de dados usa `PATCH`. Exceção: `PUT /api/produtos/:id/imagem` substitui integralmente
a imagem principal por um único arquivo (contrato de 14/11/2026, abaixo).

### Mapa de rotas reservadas

Antes de criar uma rota fora desta lista, adicione-a aqui para o outro saber.

Cada rota indica quem pode usá-la: **(público)** qualquer visitante · **(logado)** cliente ou admin ·
**(cliente)** cliente logado · **(cliente, dono)** só se o recurso for do cliente logado ·
**(admin)** equipe da loja · **(gateway)** notificação do gateway de pagamento.
Rotas `/me` são registradas no router **antes** das rotas `/:id`.
Em `/api/clientes`, logo depois das `/me` vem a guarda única `clienteRoutes.use(autenticar, exigirAdmin)`, o mesmo
padrão da D-41 em orçamentos: toda rota registrada abaixo dela já nasce só de admin. Uma rota `/me` nova (ex.:
`/me/vendas`) precisa ser registrada **acima** da guarda. Caminho desconhecido em `/api/clientes` responde `401`
(sem login) ou `403` (cliente) antes de chegar ao `404`.

**Celio — auth / clientes / vendas / pagamentos / orçamentos**
```
GET    /api/health                              (público — { status, banco }; 503 se o banco não responde)
POST   /api/auth/cadastro                       (público, rate limit)
POST   /api/auth/login                          (público, rate limit — cria sessão, cookie "sid")
POST   /api/auth/logout                         (logado)
POST   /api/auth/esqueci-senha                  { email }   (público, rate limit por IP e por e-mail — 202 sempre igual; ver seção 6)
POST   /api/auth/redefinir-senha                { token, novaSenha }   (público, rate limit — 204; ver seção 6)
GET    /api/auth/sessao                         (logado — usuário da sessão atual)

GET    /api/clientes/me                         (cliente)
PATCH  /api/clientes/me                         { nome?, email?, telefone?, senhaAtual? }   (cliente — senhaAtual quando o e-mail muda, D-47; ver seção 6)
PATCH  /api/clientes/me/senha                   (cliente)
DELETE /api/clientes/me                         { senha }   (cliente — anonimiza, LGPD; ver seção 6)
GET    /api/clientes/me/enderecos               (cliente)
POST   /api/clientes/me/enderecos               (cliente)
PATCH  /api/clientes/me/enderecos/:enderecoId   (cliente, dono)
DELETE /api/clientes/me/enderecos/:enderecoId   (cliente, dono)
GET    /api/clientes/me/vendas                  ?status=&pagina=&limite=   (cliente — ver seção 6)
GET    /api/clientes/me/vendas/:id              (cliente, dono — inclui itens, histórico e pagamento; ver seção 6)

GET    /api/clientes                            ?busca=&papel=&pagina=&limite=   (admin — ver seção 6)
GET    /api/clientes/:id                        (admin — inclui endereços, totalVendas e totalGasto; ver seção 6)
PATCH  /api/clientes/:id                        { ativo }   (admin — ativar/desativar; ver seção 6)
DELETE /api/clientes/:id                        (admin — anonimiza, LGPD; ver seção 6)
GET    /api/clientes/:id/vendas                 ?status=&pagina=&limite=   (admin — ver seção 6)

POST   /api/frete/calcular                      (público, rate limit)

POST   /api/vendas                              (cliente — cria venda + itens + baixa estoque, numa transação)
POST   /api/vendas/:id/pagamentos               (cliente, dono, rate limit — gera o Pix; ver seção 6)
POST   /api/vendas/:id/cancelar                 { motivo? }   (cliente, dono, antes do envio; ou admin — ver seção 6, Lote 12)
  ↓ guarda única vendaRoutes.use(autenticar, exigirAdmin) (D-41): rota de cliente nova fica ACIMA desta linha
GET    /api/vendas                              ?clienteId=&status=&tipoEntrega=&de=&ate=&problemaPagamento=&pagina=&limite=   (admin)
GET    /api/vendas/:id                          (admin — o detalhe do cliente + a conta e todos os pagamentos)
GET    /api/vendas/:id/historico                (admin — com origem, quem mudou e a observação)
POST   /api/vendas/:id/status                   { status, observacao?, codigoRastreio? }   (admin)

POST   /api/pagamentos/webhook                  (gateway — validado por segredo e assinatura, processado pela reconsulta; ver seção 6)
POST   /api/pagamentos/:id/concluir-estorno     { motivo }   (admin — devolução manual do pagamento indevido, depois de 5 tentativas)
POST   /api/pagamentos/:id/simular              (admin — só na demonstração: PERMITIR_SIMULACAO_PIX=true e chave de teste; senão 404)

GET    /api/orcamentos                          ?status=&pagina=&limite=   (admin — paginado, ver seção 4)
POST   /api/orcamentos                          (público, rate limit: 5 por hora por IP, contando os que deram certo)
PATCH  /api/orcamentos/:id                      { status }   (admin — novo, em_atendimento ou concluido)
```

**Dev 2 — catálogo / estoque**
```
GET    /api/categorias               ?pagina=&limite=                         (público)
GET    /api/categorias/:id                                                    (público)
POST   /api/categorias                                                        (admin)
PATCH  /api/categorias/:id                                                    (admin)
DELETE /api/categorias/:id                                                    (admin — somente sem produtos vinculados)
GET    /api/produtos                 ?categoria=&busca=&preco_min=&preco_max=&ordem=&pagina=&limite=   (público)
GET    /api/produtos/:id                                                      (público)
POST   /api/produtos                                                          (admin)
PATCH  /api/produtos/:id                                                      (admin)
PUT    /api/produtos/:id/imagem                                               (admin — multipart, campo imagem)
DELETE /api/produtos/:id/imagem                                               (admin — sem corpo, 200 com DTO)
GET    /api/midias/produtos/:arquivo                                          (público — versão gerenciada de produto ativo)
DELETE /api/produtos/:id                                                      (admin)
GET    /api/peixes                   ?temperatura=&ph=&tamanho_max=&aquario_litros=&dificuldade=&temperamento=&tipo_agua=&busca=&pagina=&limite=   (público)
GET    /api/peixes/:id                                                        (público)
GET    /api/servicos                                                          (público)

GET    /api/estoque                  ?busca=&categoria=&ativo=&em_estoque=&ordem=&pagina=&limite= (implementado em 15/11/2026) (admin)
GET    /api/estoque/:produtoId       (saldo atual; implementado em 03/11/2026) (admin)
GET    /api/estoque/movimentacoes    ?produtoId=&tipo=&de=&ate=&pagina=&limite= (geral/filtros ampliados em 15/11/2026) (admin)
POST   /api/estoque/movimentacoes    (entrada / ajuste positivo/negativo / saída; implementado em 03/11/2026) (admin)
```

---

O POST administrativo tem contrato em [estoque administrativo](docs/estoque-admin-2026-11-03.md).
Listagem de saldos, saldo por produto e histórico geral/filtrado estão implementados conforme a seção abaixo.
`GET /api/estoque` lista o saldo atual; `GET /api/estoque/movimentacoes` continua consultando o histórico.
Os helpers de baixa/devolução
por venda já estão implementados (D-50), sem reserva separada, e são consumidos por B2 no mesmo `PoolClient`.
A orquestração financeira e suas pendências continuam sob responsabilidade de B2; ver a seção 8.

### Estoque — consultas administrativas de saldo e histórico (03/11/2026; ampliadas em 15/11/2026)

As leituras exigem cookie `sid` válido e papel **atual** de admin. Sem sessão/revogada/expirada/conta inativa: `401`;
cliente: `403`. Como nas leituras administrativas de produtos, não exigem `Origin`; CORS não substitui autorização.
GET/HEAD, inclusive erros, enviam `Cache-Control: no-store` e `Vary: Cookie`. Escritas continuam exigindo `Origin`.

#### Listagem de saldos atuais — 15/11/2026

`GET /api/estoque` retorna `{ itens, total }`, com os mesmos quatro campos da consulta individual:

```json
{"itens":[{"produtoId":42,"nome":"Filtro externo","ativo":true,"saldoAtual":7}],"total":1}
```

`saldoAtual` vem diretamente de `produtos.estoque`: unidades disponíveis segundo a regra vigente, já reduzidas
na criação da venda. Não soma histórico, não reconcilia e não calcula reserva adicional ou estoque físico total.
Um produto inativo pode manter unidades e aparecer nesta leitura administrativa; isso não o torna comprável.
Não acrescenta categoria/ficha/imagem/histórico ou dados de cliente ao DTO. A API pública continua usando
somente a disponibilidade `emEstoque`, sem divulgar quantidades.

| Query opcional | Contrato |
|---|---|
| `busca` | Substring somente em nome, sem diferenciar caixa (ILIKE); trim, 1–150 unidades UTF-16 como no catálogo, sem controles internos. `%`, `_`, `!` e barra invertida são literais; usa ESCAPE `!` |
| `categoria` | Slug do catálogo, trim, 1–80 caracteres, `[a-z0-9]+(-[a-z0-9]+)*`; slug válido inexistente retorna lista vazia, sem404 |
| `ativo` | Somente `true` ou `false`, minúsculos e sem espaços; omitido inclui ativos e inativos |
| `em_estoque` | Somente `true` (saldo>0) ou `false` (saldo=0); omitido inclui ambos |
| `ordem` | `nome`, `-nome`, `saldo` ou `-saldo`; padrão nome crescente. Todas usam produtoId crescente como desempate |
| `pagina`, `limite` | Padrões1/20, teto100; inteiros positivos canônicos e offset seguro, como no histórico |

Não há filtros de preço, estoque baixo/`abaixoDe`, data ou tipo de movimento nesta listagem. A indicação antiga
de `abaixoDe` no mapa era apenas uma reserva sem handler; o incremento atual adota o contrato acima e rejeita
esse parâmetro com400. Campos desconhecidos/repetidos/arrays/objetos, booleanos fora do formato e paginação
malformada recebem `400 {erro,detalhes?}`. Autorização ocorre antes da validação e da leitura dos saldos.

Total é contado depois de todos os filtros e antes da página, na mesma instrução/snapshot SQL dos itens.
Página além do fim mantém total e itens[]; lista vazia retorna200 com total0. Valores são parâmetros e a
ordenação vem de mapa fechado, sem locks de escrita ou consultas adicionais por produto. Ordem textual segue
a collation do PostgreSQL, como nas listas existentes. Alterações entre requisições podem deslocar páginas,
especialmente ao ordenar por saldo; não é um snapshot da navegação inteira.

Não há schema, índice ou migração nova neste incremento. EXPLAIN com10mil produtos fictícios e os índices
existentes está no [relatório de saldos](docs/estoque-saldos-2026-11-15.md). Rotas individuais, histórico e todas
as escritas mantêm comportamento e contrato. Exemplos: [estoque-saldos.http](http/estoque-saldos.http).

```text
GET /api/estoque
GET /api/estoque?busca=Filtro&categoria=filtros&ativo=true&em_estoque=true&ordem=-saldo&pagina=1&limite=20
GET /api/estoque?ativo=false&em_estoque=false&ordem=nome
```

Falha do banco preserva `500 { "erro": "Erro interno do servidor" }`, sem SQL/credenciais/driver na resposta.

`GET /api/estoque/42` retorna, inclusive para inativo:

```json
{"produtoId":42,"nome":"Peixe de exemplo","ativo":false,"saldoAtual":7}
```

Preserva o caminho `/:produtoId` já previsto no mapa; não cria alias `/produtos/:id`. `saldoAtual` lê
`produtos.estoque` no instante da consulta. Não aceita query. IDs são strings decimais canônicas de 1 a
2147483647 na URL, sem sinal, espaços, zeros à esquerda, frações ou expoentes.

`GET /api/estoque/movimentacoes?produtoId=42&pagina=1&limite=20` retorna:

```json
{"itens":[{"operacaoId":"6229c4e2-a4c4-4bb7-a07d-43b9048bde90","produtoId":42,"tipo":"entrada","quantidade":2,"delta":2,"saldoAnterior":5,"saldoPosterior":7,"criadoEm":"2026-11-03T15:00:00.000Z","motivo":"Reposição conferida","origem":"admin","autorId":9}],"total":1}
```

- **Evolução de 15/11/2026:** `produtoId` passa de obrigatório a opcional. Ausência significa consulta **geral**,
  incluindo todos os produtos e todo o histórico, sem período padrão oculto. Chamadas antigas por produto mantêm
  DTO, política de inexistência e ordenação. Informado, o ID tem o mesmo domínio da consulta de saldo.
- Somente `produtoId`, `tipo`, `de`, `ate`, `pagina` e `limite` são aceitos. Desconhecidos, repetidos, arrays,
  objetos e valores vazios/malformados retornam `400` antes da consulta de histórico.
- `tipo`: um de `entrada`, `ajuste_positivo`, `ajuste_negativo`, `saida`, `abertura`, `baixa_venda`, `estorno_venda`.
  É o tipo do **movimento**, não a origem: `tipo=admin` ou `tipo=venda` é inválido. Filtra também os internos;
  isso não autoriza criar esses tipos no POST administrativo.
- `de` inclusivo e `ate` exclusivo, sobre `movimentacoes_estoque.criado_em`. Cada um é opcional; juntos exigem
  `de < ate`, comparando os instantes normalizados em UTC, inclusive microssegundos. Nenhum limite implícito.
  Formato aceito: ISO 8601 estendido `AAAA-MM-DDTHH:mm:ss[.ffffff]Z` ou fuso numérico `±HH:mm`.
  Ano 0001–9999 (também após conversão UTC), segundos obrigatórios, fração opcional de 1–6 dígitos, `T`/`Z`
  maiúsculos; offset com hora 00–23/minuto 00–59. Não aceita só dia, hora sem fuso, hora 24, segundo 60,
  data inexistente, espaços ou fração que o banco teria de arredondar. Não normaliza 30/02 para março.
  Na query, codifique `+` como `%2B` (ou use URLSearchParams/`curl --data-urlencode`).
- `pagina`: inteiro positivo seguro, padrão 1; `limite`: inteiro 1–100, padrão 20. Notação canônica e deslocamento
  inteiro seguro, conforme as demais listas. Total precede paginação; página além do fim mantém total e `itens: []`.
- Ordem `criado_em DESC, id DESC`; BIGSERIAL de desempate é interno, não é exposto nem convertido para Number.
  Existência, contagem e página compartilham uma consulta/snapshot PostgreSQL, com valores parametrizados.
  Inserções entre requisições podem deslocar páginas; não há cursor/snapshot entre requests.
- Inclui abertura legada: tipo/origem `abertura`, autorId null, quantidade/delta iguais ao saldo registrado
  (inclusive zero), saldoAnterior 0. Produto novo sem movimentos retorna `{ "itens": [], "total": 0 }`.
- `saldoPosterior` é **histórico**. O POST mantém seu `saldoAtual` histórico por compatibilidade/idempotência.
  Datas são ISO UTC com milissegundos. `autorId` é a FK técnica para rastrear autoria; não há nome/e-mail,
  chave idempotente, hash, cookie, credenciais ou ID interno do movimento no DTO.
- Desde 04/11/2026, movimentos internos `baixa_venda`/`estorno_venda` usam `origem: "venda"`, `autorId: null`
  e acrescentam `vendaId` e `operacaoOriginalId` (null na baixa, UUID da baixa no estorno). As respostas de
  admin/abertura preservam os mesmos campos anteriores, sem essas duas chaves. Não expõe ID interno de movimento.
  O POST administrativo continua aceitando somente seus quatro tipos; enviar tipos de venda retorna `400`.
- Se `produtoId` foi informado e inexiste: `404 { "erro": "Produto não encontrado" }`, mesmo se o período/tipo
  não retornar movimentos; inativo continua acessível. Sem produto ou com produto existente sem resultados:
  `200 { "itens": [], "total": 0 }`. Parâmetros: `400 { erro, detalhes }`;
  banco: `500 { "erro": "Erro interno do servidor" }`. Autorização precede validação/consulta. O formato de erro
  local permanece diferente de `{ erro: codigo, mensagem }` do PDF, sem exposição de SQL/stack.

Desde a evolução de vendas, as leituras requerem `30_estoque.sql` e `31_estoque_vendas.sql`.
O índice existente `(produto_id,criado_em,id)` é preservado. A migração incremental **33_estoque_consultas.sql**
adiciona somente `(criado_em DESC,id DESC)` para consultas gerais/período, justificada por EXPLAIN com 120 mil
movimentos fictícios. Não altera dados ou versões aplicadas. Bootstrap novo inclui33; base existente usa
`npm run db:migrar-consultas-estoque` em janela autorizada com backup/pausa de escritas, ou SQL operacional via psql.
O runner antigo de estoque continua aplicando somente30/31. Sem33 a consulta funciona, com possível custo maior;
construção normal do índice bloqueia escritas enquanto executa. Não aplicar silenciosamente em base compartilhada.
Em base existente, seguir o procedimento
incremental do relatório administrativo antes de habilitar o módulo, sem reset. Leituras não escrevem nem
reconciliam automaticamente; não inventam saldo/histórico. Cadastro zero, PATCH protegido e API pública
(`emEstoque`, sem quantidade/histórico) permanecem iguais. Helpers internos de venda estão descritos na seção 8;
as leituras não reservam nem debitam unidades.
Homologação: [consultas e integração isolada](docs/estoque-leituras-integracao-2026-11-03.md).
Ampliação, análise de índices, testes atuais e exemplos:
[consultas de movimentos — 15/11/2026](docs/estoque-consultas-2026-11-15.md),
[estoque-consultas.http](http/estoque-consultas.http).

Exemplos (sempre admin):

```text
GET /api/estoque/movimentacoes
GET /api/estoque/movimentacoes?produtoId=42&pagina=1&limite=20
GET /api/estoque/movimentacoes?tipo=baixa_venda
GET /api/estoque/movimentacoes?de=2026-11-01T00:00:00Z&ate=2026-12-01T00:00:00Z
GET /api/estoque/movimentacoes?produtoId=42&tipo=entrada&de=2026-11-01T00:00:00-03:00&ate=2026-12-01T00:00:00-03:00&pagina=2&limite=10
```

O intervalo final inclui início e exclui início de dezembro no fuso indicado. Os filtros preservam precisão
de microssegundos; `criadoEm` da resposta mantém o formato antigo ISO UTC com **milissegundos**. Não muda nem
arredonda os timestamps persistidos; dois movimentos distintos podem ter o mesmo `criadoEm` serializado.

## 4. Formato do JSON

- Chaves em **camelCase** na API. No banco é **snake_case**. A conversão é feita **no repository**, com alias no SQL:
  ```sql
  SELECT id, nome, criado_em AS "criadoEm", categoria_id AS "categoriaId" FROM produtos
  ```
- **IDs**: `number` (vêm de `SERIAL`). Chave estrangeira na API: `<entidade>Id` → `clienteId`, `produtoId`.
- **Dinheiro**: sempre **inteiro em centavos** (`8990` = R$ 89,90), em todo lugar: banco, API, tipos. Nunca `float`. Quem formata para "R$" é o frontend.
- **Datas**: string ISO 8601 em UTC (`"2026-10-15T14:30:00.000Z"`). Filtro só por dia: `?de=2026-10-01&ate=2026-10-31`.
- **Enums**: string minúscula em `snake_case`, igual ao `CHECK` do banco: `"semi_agressivo"`, `"aguardando_pagamento"`.
- **Campo vazio**: `null` (não omitir, não `""`).
- **Sucesso** devolve o recurso direto, sem envelope (`{ id, nome, ... }` ou `[...]`), exceto nas listagens paginadas.

### Paginação

Toda listagem que pode crescer (clientes, vendas, produtos, movimentações) é paginada:

```
GET /api/clientes?pagina=1&limite=20
```
```json
{
  "dados": [ { "id": 1, "nome": "Ana" } ],
  "total": 57,
  "pagina": 1,
  "limite": 20
}
```
- `pagina` começa em **1**. `limite` padrão **20**, máximo **100**.
- `/servicos` continua retornando array simples nesta implementação.

### Categorias — contrato implementado em 25/10/2026

`GET /api/categorias` consulta o PostgreSQL e segue o envelope de listas do
`API_Aquarilandia_Rotas.pdf` (referência histórica não distribuída neste repositório), página 1, e o acesso público da página 2:

```http
GET /api/categorias?pagina=1&limite=1
```
```json
{
  "itens": [{ "id": 1, "nome": "Peixes", "slug": "peixes" }],
  "total": 12
}
```

- Cada item contém somente `id`, `nome` e `slug`. A ordem é `id` crescente.
- `total` conta todas as categorias, independentemente da página. Página além do fim retorna `itens: []`.
- `pagina` e `limite` são parâmetros de query, não campos da resposta. Os padrões são 1 e 20, conforme o PDF.
- Ambos devem ser inteiros positivos em notação decimal, sem zeros à esquerda; `limite` máximo 100,
  preservando o teto local. São recusados valores repetidos, vazios, fracionários, fora do intervalo
  seguro de inteiros (inclusive o deslocamento calculado) e parâmetros não previstos.
- Query inválida retorna `400 { "erro": "Parâmetros inválidos", "detalhes": { ... } }` sem consultar o banco.
- Falha do banco segue o handler existente: `500 { "erro": "Erro interno do servidor" }`, sem detalhes internos.

**Divergências resolvidas neste incremento:** o PDF propõe `{ itens, total }` para listas; este documento antes
dispensava paginação para categorias e usava `{ dados, total, pagina, limite }` nas demais listas. A instrução
do incremento prioriza o PDF para categorias. Essa escolha não migra as outras rotas. O PDF também propõe
erros com código em `erro` e texto em `mensagem`; a rota mantém `AppError`/`errorHandler` e o formato atual
da API, conforme solicitado, sem introduzir uma mudança global nos erros.

**Consumidores:** não há chamada HTTP à rota no frontend atual; navegação, filtros e busca importam
`frontend/src/data/categorias.js`. Esses dados têm `icone`/`dica` e filtram produtos mockados pelo nome.
Uma futura integração deve ler `itens`, percorrer as páginas quando necessário e definir a apresentação
de ícones/dicas. Não tratar a resposta como array nem enviar `slug` aos filtros legados sem adaptá-los.
A listagem de produtos segue o incremento abaixo. As demais rotas permanecem no formato atual.
Testes e execução: [`testes/README.md`](testes/README.md).

### Categorias — detalhe e administração implementados em 25/10/2026

As quatro rotas complementam a listagem existente, conforme a página 2 do
`API_Aquarilandia_Rotas.pdf` (referência histórica não distribuída neste repositório). O DTO de leitura, criação e edição é sempre
`{ id, nome, slug }`, com ID numérico do PostgreSQL. A listagem mantém `{ itens, total }`, paginação e ordem por ID.

| Método e caminho | Acesso | Corpo | Sucesso |
|---|---|---|---|
| `GET /api/categorias/:id` | Público | — | `200` com a categoria |
| `POST /api/categorias` | Admin | `{ nome, slug }` | `201` com a categoria criada |
| `PATCH /api/categorias/:id` | Admin | `{ nome?, slug? }`, ao menos um campo | `200` com a categoria atualizada |
| `DELETE /api/categorias/:id` | Admin | — | `204` sem corpo |

```http
POST /api/categorias
Origin: http://localhost:5173
Cookie: sid=<token da sessão admin>
Content-Type: application/json

{ "nome": "Acessórios de manutenção", "slug": "acessorios-manutencao" }
```
```json
{ "id": 13, "nome": "Acessórios de manutenção", "slug": "acessorios-manutencao" }
```

**Autorização:** as três escritas passam por `autenticar`, pelo novo `exigirAdmin` e por `exigirOrigem`, nessa
ordem. A sessão é o cookie `sid` existente, cujo hash é consultado em `sessoes` junto ao papel atual em `clientes`.
Sem sessão válida, vencida, revogada ou com cliente inativo: `401`. Cliente autenticado sem papel `admin`: `403`.
Admin com `Origin` ausente ou diferente de `CORS_ORIGIN`: `403`, aplicando a proteção CSRF já prevista na seção 11.
Não há papel vindo do corpo, query ou header, nem novo login/cadastro. Os middlewares novos são usados somente
nas escritas de categorias neste incremento; não se afirma que as demais rotas já apliquem toda a convenção.

**Validação e edição:**

- IDs: inteiros de 1 a 2147483647, em decimal sem zeros à esquerda, como em produtos/peixes. ID malformado: `400`;
  categoria inexistente: `404` em GET/PATCH/DELETE.
- `nome`: string com 2–80 caracteres Unicode após remover espaços nas pontas, sem caracteres de controle.
- `slug`: string com 1–80 caracteres após remover espaços nas pontas, letras minúsculas ASCII/números,
  com hífens simples entre grupos. Não é gerado automaticamente nem convertido para minúsculas.
- Somente `nome` e `slug` são aceitos. Campos desconhecidos, `null`, tipos inválidos, POST incompleto e PATCH
  vazio retornam `400 { erro: "Dados inválidos", detalhes: { ... } }`. Campos omitidos no PATCH são preservados.
- `categorias_nome_key` e `categorias_slug_key` são a autoridade de unicidade: violação `23505` retorna `409`
  com detalhe do campo. Não há consulta prévia sujeita a corrida. Nomes seguem a comparação do banco,
  sem normalização de caixa ou acentos; o mesmo valor do próprio registro pode ser reenviado na edição.
- Os slugs estruturais `peixes`, `aquarios`, `filtros`, `bombas`, `iluminacao`, `termostatos`, `racoes`,
  `condicionadores`, `substratos`, `plantas` e `decoracoes` não podem ser renomeados: `409` com detalhe de `slug`.
  Seus nomes continuam editáveis. A condição faz parte do próprio UPDATE para preservar os discriminadores
  de fichas/filtros e os atalhos de peixes, que já dependem desses valores. Outras categorias permitem editar
  ambos os campos. O PDF não define essa regra; mudar esses identificadores exige uma evolução conjunta dos
  mapeamentos, fora deste incremento. A exclusão continua seguindo somente a regra de vínculos abaixo.

**Exclusão e concorrência:** `categorias` não possui coluna de desativação. O DELETE é físico, parametrizado e
feito diretamente no banco. `produtos_categoria_id_fkey` impede excluir uma categoria com qualquer produto,
inclusive inativo; a violação `23503` é traduzida para `409`, sem detalhes internos. A mesma garantia vale se uma
inserção concorrente confirmar um vínculo enquanto o DELETE aguarda. Não há cascata, exclusão de produtos ou
checagem prévia como única proteção. Sem registro, retorna `404`.

**Diferenças de contrato:** o PDF não detalha corpos, regras de slug ou limites dos campos; esses foram definidos
acima a partir do schema e das consultas existentes. O prefixo local permanece `/api`. A regra genérica local
de soft delete não se aplica a categorias, pois o PDF e este incremento exigem exclusão sem produtos e o schema
não oferece desativação. A validação de corpo usa `400` conforme o PDF, como exceção ao `422` genérico local.
O erro permanece `{ erro: "mensagem", detalhes?: { ... } }`, em vez de `{ erro: "codigo", mensagem: "texto" }`
do PDF. Falhas inesperadas continuam `500 { erro: "Erro interno do servidor" }`.

Testes HTTP e com sessões/PostgreSQL reais verificam o ciclo completo e sua reflexão na listagem,
unicidade concorrente, FK com produtos ativos/inativos e inserção concorrente, além das regressões de produtos
e peixes. Não há mudança de schema/seed nem de consumidores do frontend.

### Produtos — listagem pública implementada em 25/10/2026

`GET /api/produtos` consulta `produtos` e `categorias` no PostgreSQL, sempre com `produtos.ativo = true`.
Segue o envelope e os filtros gerais do `API_Aquarilandia_Rotas.pdf` (referência histórica não distribuída neste repositório), páginas 1–3.
O seed atual cria categorias, mas não produtos: sem cadastro no banco, a resposta é `{ "itens": [], "total": 0 }`.

Exemplo ilustrativo para um banco com três produtos ativos correspondentes ao filtro:

```http
GET /api/produtos?categoria=filtros&ordem=preco&pagina=1&limite=1
```
```json
{
  "itens": [{
    "id": 42,
    "categoriaId": 3,
    "categoria": "filtros",
    "nome": "Filtro externo",
    "descricao": "Compacto silencioso",
    "marca": "Aqua",
    "preco": 8990,
    "imagemUrl": null,
    "emEstoque": true
  }],
  "total": 3
}
```

**DTO adotado:** somente os campos do exemplo. IDs são numéricos; `categoria` é o slug obtido pelo relacionamento
com `categorias`; preço é o `INTEGER` do banco, sem conversão de unidade (`8990` = R$ 89,90).
`descricao`, `marca` e `imagemUrl` preservam `null`. `emEstoque` deriva de `estoque > 0`; não expõe a quantidade.
O gerenciamento da imagem é exclusivo das rotas `/produtos/:id/imagem`, documentadas ao final;
`POST` e `PATCH /produtos` continuam recusando `imagemUrl`.
Não há `icone`, `ativo` ou datas neste DTO público. A ficha técnica só aparece na
listagem quando solicitada explicitamente com `incluir_ficha=true`.

| Parâmetro | Regra |
|---|---|
| `pagina`, `limite` | Mesmo padrão de categorias: 1/20, inteiros positivos, limite máximo 100 e deslocamento seguro. |
| `categoria` | Slug com 1–80 caracteres, letras minúsculas ASCII/números separados por hífens; nunca o nome de exibição. Slug válido inexistente retorna lista vazia. |
| `busca` | Texto após `trim`, de 1–150 caracteres; trecho do nome, descrição ou marca, sem diferenciar caixa. Não remove acentos. `%`, `_` e `!` são literais. |
| `preco_min`, `preco_max` | Limites inclusivos, em centavos inteiros de 0 a 2147483647 (tipo `INTEGER` do schema). Mínimo não pode superar máximo. |
| `ordem` | `nome` (padrão), `preco` (crescente) ou `-preco` (decrescente); todas desempatam por `id` crescente. |
| `incluir_inativos` | Ausente ou `false`: consulta pública de ativos. `true`: sessão válida e papel atual admin (`401`/`403`); inclui ativos e inativos, conforme seção administrativa abaixo. Outros valores são `400`. |
| `incluir_ficha` | Ausente ou `false`: mantém os campos básicos. `true`: acrescenta `ficha` em cada item, com os mesmos campos públicos/defaults/nulos do detalhe. Aceita apenas um literal `true` ou `false`; outros formatos retornam `400`. |

O montador utiliza `incluir_ficha=true` para evitar uma chamada de detalhe por produto.
As fichas são lidas apenas para os itens da página, na mesma consulta SQL da listagem
e contagem. O limite continua sendo 100 produtos por página. Produto sem ficha retorna
`ficha: null`; a categoria do produto determina a tabela e os campos públicos da ficha.
Essa opção também pode ser usada na listagem administrativa autenticada; ela não concede
acesso a produtos inativos nem acrescenta campos administrativos à consulta pública.

- Valores numéricos usam notação decimal sem zeros à esquerda; valores repetidos, vazios, fora dos limites,
  parâmetros desconhecidos ou inválidos retornam `400`, antes de consultar o banco. Os filtros técnicos estão descritos abaixo.
- `total` é a quantidade de produtos **ativos que atendem a todos os filtros**, antes da paginação; página além
  do fim mantém esse total e retorna `itens: []`. Página e contagem compartilham o snapshot de uma consulta SQL.
- Os filtros usam parâmetros SQL; a ordenação vem de uma lista fechada de fragmentos, nunca do texto livre recebido.
- Erros mantêm o contrato de categorias e o handler existente: `400 { erro, detalhes }` para parâmetros inválidos
  e `500 { "erro": "Erro interno do servidor" }` para falha do banco, sem informação interna na resposta.

**Pendências frente ao PDF:** os filtros técnicos previstos para a listagem estão implementados na seção abaixo.
`incluir_inativos=true` depende de `autenticar`/`exigirAdmin`; não basta enviar cookie ou indicar um papel na query.
O Ciclo 2 implementa a consulta administrativa descrita abaixo. Não há alteração global para erros `{ erro: codigo, mensagem }`.
`GET /api/produtos/:id` agora usa os mesmos IDs e campos básicos, conforme o incremento de detalhe abaixo.

**Consumidores (Ciclos 1/2):** a camada `frontend/src/services/catalogo.js` consulta a API real, lê `itens`,
usa IDs numéricos e mantém preços em centavos. Disponibilidade/Z–A e ordenação/preço dos peixes, quando
não suportados pela API, são aplicados sobre todas as páginas. O carrinho salva somente IDs/quantidades e
reconstrói preços/disponibilidade pela API pública. Não usa `incluir_inativos=true`.

### Produtos — consulta administrativa de inativos e reativação (Ciclo 2)

| Método/caminho | Acesso e resultado |
|---|---|
| `GET /api/produtos?incluir_inativos=true` | Sessão/admin; lista ativos e inativos. Mesmos filtros e paginação da listagem pública. |
| `GET /api/produtos?incluir_inativos=true&ativo=false` | Sessão/admin; somente inativos; `ativo=true` limita aos ativos; omissão inclui ambos. |
| `GET /api/produtos/:id?incluir_inativos=true` | Sessão/admin; objeto ativo ou inativo, ou `404` se inexistente. |
| `POST /api/produtos/:id/reativar` | Sessão/admin/Origin; sem corpo ou `{}`; `200` com detalhe administrativo. |

`incluir_inativos` deve ser um único literal `true`/`false`. `ativo` é um único booleano e só existe na
listagem administrativa com a flag `true`; não é aceito na listagem pública ou no detalhe. Valores
repetidos, arrays, parâmetros desconhecidos e filtros inválidos não ampliam acesso. Autorização precede
validação dos filtros quando a flag é `true`. GET/HEAD não exigem Origin, como as demais leituras.
GETs administrativos (inclusive erros `401`/`403`) usam `Cache-Control: no-store` e `Vary: Cookie`.

DTO administrativo: o mesmo DTO público, acrescido **somente de `ativo: boolean`**. Detalhe inclui a
mesma `ficha: {tipo,dados}|null`. Não expõe quantidade de estoque, datas, sessões ou dados de clientes.
Envelope `{itens,total}`, padrão 1/20, limite 100; total após todos os filtros (inclusive `ativo`) e antes
da página, no mesmo snapshot SQL. Ordenação estável por ID; valores parametrizados. Exemplo:

```http
GET /api/produtos?incluir_inativos=true&ativo=false&categoria=peixes&pagina=1&limite=20
Cookie: sid=<sessao-admin>
```

```json
{"itens":[{"id":42,"categoriaId":1,"categoria":"peixes","nome":"Peixe de exemplo","descricao":null,"marca":null,"preco":4999,"imagemUrl":null,"emEstoque":false,"ativo":false}],"total":1}
```

Sem sessão válida (incluindo vencida, revogada ou conta inativa): `401`. Cliente autenticado: `403`.
O papel atual vem do mesmo repositório de sessões; body, query e headers de papel não concedem admin.
Cookie de admin **sem a flag** continua recebendo somente os produtos públicos ativos. As rotas de
peixes não ganham nenhum modo administrativo e continuam omitindo inativos e peixes sem ficha.

**Reativação explícita:** extensão de contrato adotada neste ciclo; o PDF não define essa operação.
O `PATCH` comum continua recusando `ativo`, estoque, categoria e outros campos protegidos; produto
inativo continua `404` no PATCH. A nova operação rejeita campos de corpo/query (`400`), valida o ID
numérico e exige exatamente `Origin = CORS_ORIGIN`, além de sessão e admin. Respostas usam `no-store`.

- Inativo existente: `200` com `ativo:true`, preservando ID, categoria, preço, ficha, imagem, saldo e histórico.
- Já ativo/repetição: `200` com o mesmo estado, **sem novo UPDATE nem alteração de timestamp**.
- Inexistente: `404`; ID/corpo/query inválido: `400`; sem sessão: `401`; cliente/Origin inválido: `403`.
- Falha inesperada: `500` genérico, com rollback; mensagens/SQL internos não são devolvidos.
- Não altera estoque. Um peixe legado sem ficha pode ser reativado como produto genérico (`ficha:null`),
  mas continua ausente dos atalhos de peixes. Disponibilidade continua derivada do saldo existente.

A transação usa `comTransacao` e `SELECT ... FOR NO KEY UPDATE` por ID, incluindo inativos. Serializa
com DELETE, PATCH que encontre produto ativo e outras reativações; lê o DTO antes do commit, com a
mesma conexão. DELETE depois de reativar deixa inativo; reativar depois de DELETE deixa ativo. Dois
reativar têm sucesso, com uma escrita no máximo. PATCH que já observa inativo pode responder `404`;
reativar não promete executar novamente uma edição rejeitada. Uma operação posterior pode mudar o
estado depois da resposta; não há trava permanente nem reserva de unidades.

O frontend não tem área administrativa ou cliente autenticado de catálogo adequado neste checkpoint;
nenhum painel novo foi criado. Consumo administrativo deve seguir cookies/CSRF existentes, sem
reutilizar o helper de GET público que usa `credentials: omit`.

### Produtos — filtros técnicos implementados em 25/10/2026

Os filtros da página 3 do `API_Aquarilandia_Rotas.pdf` (referência histórica não distribuída neste repositório) usam as colunas existentes
das fichas, sem mudar schema ou DTO. Exemplo:

```http
GET /api/produtos?categoria=aquarios&tipo_agua=doce&volume_min=60&volume_max=100&ordem=preco
```

| Filtro | Categorias e regra implementada |
|---|---|
| `tipo_agua` | `doce`, `salobra` ou `marinho`. Peixes usam igualdade de `peixes.tipo_agua`. Aquários, rações e condicionadores usam `tipo_agua` exato ou `ambos` para consultas doce/marinho; não há representação de salobra nessas tabelas. Decorações seguem a convenção abaixo. |
| `volume_min`, `volume_max` | Somente aquários com `aquarios.volume_litros >= volume_min` e/ou `<= volume_max`. Limites inclusivos, em litros. |
| `vazao_min` | Somente filtros ou bombas com `vazao_lh >= vazao_min`. Limite inclusivo, em L/h. |
| `indicado_plantado` | Somente substratos. `true` exige `substratos.tipo = 'fertil'`; `false` exige tipo diferente de `fertil`. |
| `precisa_co2` | Somente plantas com `plantas.precisa_co2` igual ao booleano recebido. |
| `iluminacao` | Somente plantas com `plantas.iluminacao_exigida` igual a `baixa`, `media` ou `alta`. Não filtra a categoria de equipamentos de iluminação. |

**Ambiguidades do contrato e regras escolhidas:**

- O PDF não explica `ambos`, valor do schema para aquários, rações e condicionadores. Interpretamos como
  compatibilidade com água doce **e** marinha. Não inferimos compatibilidade com salobra. A query recebe um
  tipo de água concreto; `tipo_agua=ambos` retorna `400`, assim como valores fora dos enums.
- Decorações não têm coluna `tipo_agua`, apenas `seguro_marinho`. A convenção de consulta considera água doce
  como padrão para fichas de decoração existentes; marinho exige `seguro_marinho = true`; salobra não inclui
  decorações por ausência de informação no modelo. A flag verdadeira também não exclui a decoração da busca doce.
- Não existe coluna `indicado_plantado`. Usamos o tipo explícito `fertil` como classificação para esse filtro.
  `false` inclui os demais tipos cadastrados (areia, cascalho, argila e coral), sem usar `altera_ph` como substituto.
  Essa classificação não expressa todas as possibilidades de uso de um substrato com plantas. Uma regra mais
  detalhada depende de definição da equipe e eventual evolução do modelo, não incluída neste incremento.

**Combinações e integridade:** todos os filtros são combinados por **E** com categoria, busca, preço e entre si.
Filtro técnico sempre exige uma ficha da categoria aplicável. Produto de outra categoria não passa por possuir
uma ficha indevidamente vinculada em outra tabela. Produtos sem ficha continuam disponíveis sem filtro técnico,
mas são excluídos quando não há a ficha necessária para avaliar o filtro. Booleano `false` não significa ausência
de filtro e também restringe a categoria. As consultas usam `EXISTS`, evitando duplicar itens na listagem.

Combinações válidas com interseção vazia retornam `200 { "itens": [], "total": 0 }`, por exemplo
`categoria=plantas&volume_min=60` ou `tipo_agua=doce&vazao_min=400`. Nenhum filtro é ignorado silenciosamente.
Combinar água e volume em aquários ou CO2 e iluminação em plantas aplica todas as condições.

**Validação:** volumes e vazão são inteiros de 1 a 2147483647, coerentes com os tipos/limites positivos do schema.
Volume mínimo maior que máximo retorna `400` com detalhe em `volume_max`. Booleanos aceitam somente `true` e
`false`; iluminação e tipo de água usam os valores exatos acima. Valores repetidos, vazios, notação exponencial,
decimais nesses campos inteiros e parâmetros malformados retornam `400` antes de acessar o banco. Os erros
mantêm o formato local `{ erro, detalhes? }`, sem mudança global para o formato proposto no PDF.

**Paginação e acesso:** envelope `{ itens, total }`, DTO público, preço em centavos, ordenações nome/preço e
desempate por ID permanecem iguais. `total` considera todos os filtros e apenas ativos antes de paginar;
página vazia preserva a contagem filtrada. Todos os valores usam parâmetros SQL e a ordenação continua fechada.
`incluir_inativos=true` usa o caminho administrativo do Ciclo 2, com sessão/admin e os mesmos filtros técnicos.
Os detalhes de produto e os dois atalhos de peixes não mudam neste incremento. Não há alteração de frontend.

### Produtos — cadastro administrativo implementado em 25/10/2026

`POST /api/produtos` usa os mesmos `autenticar`, `exigirAdmin` e `exigirOrigem` das escritas de categorias.
Exige cookie `sid` válido, papel atual `admin` e `Origin = CORS_ORIGIN`. Responde `401` sem sessão válida e
`403` para cliente ou Origin ausente/incorreto. Não há novo login nem cadastro separado de peixes.

**Entrada adotada** (o PDF, página 2, define produto + ficha, mas não especifica os campos do corpo):

```json
{
  "categoriaId": 1,
  "nome": "Betta ornamental",
  "descricao": null,
  "marca": null,
  "preco": 2500,
  "estoque": 0,
  "ficha": {
    "tipo": "peixes",
    "dados": {
      "nomeCientifico": "Betta splendens",
      "tipoAgua": "doce",
      "tamanhoAdultoCm": 6.5,
      "tempMinC": 24.5,
      "tempMaxC": 28.5,
      "phMin": 6,
      "phMax": 7.5,
      "aquarioMinLitros": 20,
      "temperamento": "semi_agressivo",
      "dificuldade": "iniciante"
    }
  }
}
```

O ID do exemplo pressupõe o seed; consulte categorias para obter o ID real. `categoriaId`, `nome` e `preco`
são obrigatórios. `categoriaId` deve ser número inteiro de 1 a 2147483647. Nome é texto não vazio de até 150
caracteres Unicode. `preco` é número inteiro de 0 a 2147483647 **centavos**, sem conversão de reais.
`descricao` e `marca` são opcionais/nulos; marca tem até 80 caracteres. Textos são aparados nas pontas;
vazios e caractere nulo são recusados. TEXT não recebe teto adicional além do parser JSON existente.

`estoqueInicial` é opcional: número inteiro entre `0` e `2147483647`, com padrão zero.
Uma quantidade positiva registra uma entrada administrativa com motivo e autor autenticado na mesma
transação do produto e da ficha; qualquer falha reverte o cadastro inteiro. Zero ou omissão não gera
movimentação. Não é permitido alterar esse campo pelo PATCH: entradas e correções posteriores usam
`POST /api/estoque/movimentacoes`. Não é necessária migração adicional além das tabelas de estoque 30/31.
O campo legado `estoque` continua opcional e aceita exclusivamente o número `0`; outros valores retornam `400`.
O produto nasce ativo pelo default do schema, sem imagem (`imagemUrl: null`), e `emEstoque` reflete
o saldo inicial. Não são aceitos `id`, `ativo`, `imagemUrl`,
`emEstoque`, datas, slug no lugar de `categoriaId` ou campos desconhecidos, inclusive dentro de ficha/dados.

**Ficha por categoria:** `ficha.tipo` é o slug da categoria consultada **no banco**. Nas 11 categorias abaixo,
ficha é obrigatória; incompatibilidade, ausência ou `null` retornam `400`. Acessórios e categorias novas sem
discriminador especializado aceitam ficha omitida/`null` e recusam fichas de outras categorias.

| Tipo | Campos obrigatórios em `ficha.dados` | Padrões quando omitidos |
|---|---|---|
| `peixes` | `nomeCientifico`, `tipoAgua`, `tamanhoAdultoCm`, `tempMinC`, `tempMaxC`, `phMin`, `phMax`, `aquarioMinLitros`, `temperamento`, `dificuldade` | `cardumeMinimo: 1` |
| `aquarios` | `volumeLitros`, `comprimentoCm`, `larguraCm`, `alturaCm`, `material`, `tipoAgua` | — |
| `filtros` | `tipo`, `vazaoLh` | — |
| `bombas` | `tipo`, `vazaoLh` | — |
| `iluminacao` | `tecnologia`, `potenciaW` | — |
| `termostatos` | `potenciaW` | `ajustavel: true` |
| `racoes` | `formato`, `pesoG`, `tipoAgua` | — |
| `condicionadores` | `tipo`, `tipoAgua` | — |
| `substratos` | `tipo`, `pesoKg` | `alteraPh: false` |
| `plantas` | `nome`, `posicao`, `iluminacaoExigida`, `dificuldade` | `precisaCo2: false` |
| `decoracoes` | `material` | `materialNatural: false`, `seguroMarinho: false` |

Desde a migração 39, o nome comercial de `condicionadores` é **Tratamento**; seu ID,
slug e discriminador de ficha permanecem iguais. `ficha.dados.tipo` também aceita
`acidificante` e `alcalinizante`, além dos tipos anteriores. `teste_agua` permanece
compatível para edição de registros antigos, mas novos testes usam **Testes**
(`slug=testes`), categoria sem ficha especializada; parâmetro medido e apresentação
podem ser informados na descrição. A migração 40 move os produtos antes identificados
como `teste_agua` para Testes, preservando seus IDs e dados. Novos cadastros com ficha
de tratamento e `tipo=teste_agua` retornam `400`, orientando usar a categoria Testes.
A edição também recusa transformar um tratamento em `teste_agua`.

O endereço comercial da loja usa `/loja?categoria=tratamento`. O filtro da API
aceita `categoria=tratamento` e `categoria=condicionadores` com os mesmos resultados,
inclusive no caminho administrativo autenticado. O DTO e o discriminador de ficha
continuam usando `condicionadores`; são identificadores técnicos estáveis.
O slug `tratamento` é reservado para esse endereço e não pode criar outra categoria.

Os demais campos públicos de cada ficha constam na tabela de detalhe abaixo; são opcionais e normalizados
para `null`. Campos com default não aceitam `null`. Booleanos exigem `true`/`false` JSON; números exigem tipo
numérico, sem coerção de strings. Enums exigem os valores exatos dos CHECKs do schema (sem tradução de rótulos).
As definições completas de colunas, enums, nulabilidade e defaults estão em `src/modulos/catalogo/ficha.definicoes.ts`,
verificadas por tipos contra `FichaTecnica` e por testes com PostgreSQL.

Limites respeitam `INTEGER`, `VARCHAR` e `NUMERIC(p,s)` do banco:

- Contagens, litros, ml, g, vazão, saídas e temperatura de cor: inteiros positivos até 2147483647.
- Dimensões e potências `NUMERIC(6,1)`: até 99999.9, com uma casa decimal; dimensões e potência obrigatória
  são positivas. Potência opcional de filtros/bombas aceita zero.
- Tamanho adulto: 0.1–9999.9 cm; temperaturas: -999.9–999.9 °C; pH: 0–14, com uma casa decimal.
- Altura manométrica: 0.01–99.99 m; peso de substrato: 0.01–999.99 kg, com duas casas decimais.
- `nomeCientifico`, `origem` e nome de planta: até 120 caracteres; granulometria: 20; cor: 40.
- Não há arredondamento silencioso: casas excedentes, valores não finitos, máximos menores que mínimos
  (temperatura, pH e volume do termostato) ou outros dados inválidos retornam `400 { erro, detalhes }`.
  Quando um limite opcional é nulo, o par segue a semântica do CHECK SQL e não exige o outro limite.

**Transação e resposta:** o service usa o helper compartilhado `comTransacao`, previsto neste documento e
agora implementado. Consulta a categoria com `FOR SHARE`, impedindo alteração/exclusão até concluir a gravação.
Produto, ficha e leitura do DTO usam a **mesma conexão**. Só retorna `201` após COMMIT, com o mesmo objeto
de `GET /api/produtos/:id`, incluindo a ficha completa/defaults/nulos. Falha de ficha ou leitura provoca rollback;
uma conexão cujo rollback falhou é descartada. O produto confirmado aparece na lista e, sendo peixe, nos atalhos.

Categoria inexistente é `400` com detalhe de `categoriaId`, consistente com os status de POST no PDF.
`peixes.nome_cientifico` é único: violação da constraint retorna `409`, inclusive para criações concorrentes,
e o produto intermediário é desfeito. Não se inventa unicidade de nome para produtos comuns. Falhas inesperadas
mantêm `500` genérico. O formato de erro local continua diferente de `{ erro: codigo, mensagem }` do PDF;
`400` de validação é uma exceção ao `422` genérico local, como nos incrementos anteriores do catálogo.

**Estoque administrativo implementado em 03/11/2026:** entradas passam por `POST /api/estoque/movimentacoes`,
com quantidade, motivo e responsável da sessão, gravando movimento e saldo na mesma transação. Este cadastro
apenas inicia o saldo em zero; não oferece entrada positiva. A divergência entre
PDF (baixa no pagamento) e decisões locais (baixa na criação da venda) permanece para decisão conjunta,
sem afetar este cadastro. Revisão do último pull: [`docs/revisao-pull-cadastro-produtos.md`](docs/revisao-pull-cadastro-produtos.md).

### Produtos — edição parcial implementada em 26/10/2026

`PATCH /api/produtos/:id` exige `autenticar`, `exigirAdmin` e `exigirOrigem`, como o POST. Sessão válida vem
do cookie `sid` e o papel atual vem do banco. Sem sessão válida: `401`; cliente: `403`; admin sem Origin
igual a `CORS_ORIGIN`: `403`. IDs seguem o mesmo inteiro positivo das consultas. Inexistentes e inativos
retornam o mesmo `404 { erro: "Produto não encontrado" }`, inclusive com sessão admin.

**Corpo de entrada** (exemplo de peixe; o tipo não é enviado):

```json
{
  "nome": "Betta ornamental",
  "preco": 3500,
  "descricao": null,
  "ficha": {
    "dados": {
      "origem": "Brasil",
      "phMin": 6.5
    }
  }
}
```

Somente `nome`, `descricao`, `marca`, `preco` e `ficha` são aceitos. É obrigatório enviar pelo menos um
campo. `ficha` aceita somente `dados`, um objeto não vazio com campos da ficha correspondente à categoria
existente. Não reenvie o DTO inteiro de GET como PATCH: `id`, `categoriaId`, `categoria`, `ativo`, `estoque`,
`imagemUrl`, `emEstoque`, datas e `ficha.tipo` são recusados com `400`, **mesmo se o valor não mudar**.
Campos desconhecidos também são recusados, em todos os níveis. Não há alteração de categoria, remoção da
ficha, imagem, desativação nem saldo por esta rota; `estoque: 0` também é proibido no PATCH.

| Entrada | Semântica |
|---|---|
| Campo omitido | Mantém o valor atual do banco; não recebe default nem substitui o restante da ficha. |
| `descricao: null`, `marca: null` | Limpa o campo. Texto não nulo segue os limites e normalização do POST. |
| `nome: null`, `preco: null` | `400`; são obrigatórios no estado final. Preço é inteiro em centavos, 0–2147483647. |
| `ficha` omitida | Mantém a ficha; não executa UPDATE na tabela de ficha. |
| `ficha: null`, `dados: null` ou `{}` | `400`; não removem a ficha nem representam uma edição. |
| Campo anulável de `ficha.dados` com `null` | Limpa somente esse campo, conforme o schema. |
| Campo obrigatório/default de ficha com `null` | `400`; defaults são de criação, não comandos para restaurar valores. |
| `ficha.dados` parcial | Combina com os valores atuais e valida o estado final; UPDATE grava só os campos enviados. |

Os enums, tipos, precisão e intervalos são os mesmos do POST e das colunas SQL. Por exemplo, editar somente
`tempMaxC`/`phMax` exige que o valor seja maior ou igual ao mínimo **atual**, inclusive após uma edição concorrente.
Um acessório/categoria sem tabela não aceita `ficha`. Produto especializado legado sem ficha pode ser reparado
enviando em `ficha.dados` todos os campos obrigatórios da categoria; edição apenas dos básicos nesse estado
retorna `400`, sem alterações parciais. As consultas públicas de dados legados sem ficha continuam iguais.

**Atomicidade e concorrência:** o helper `comTransacao` abre uma única conexão para lock, leitura, validação,
edição e composição do DTO. `FOR NO KEY UPDATE` serializa as edições do produto sem impedir leituras de FK;
a categoria recebe `FOR SHARE`. O estado é lido novamente **depois** de obter o lock. Atualizações gravam
apenas campos enviados, com colunas/tabelas de listas fechadas e valores parametrizados. A ficha usa sua tabela
existente; somente o reparo de legado sem ficha faz INSERT. `produtos.atualizado_em` é atualizado também numa
edição só da ficha. Falha em qualquer parte provoca rollback, inclusive do timestamp.

Edições simultâneas de campos distintos preservam ambos; num mesmo campo vence a última edição serializada.
Não há versionamento otimista/`If-Match` neste incremento. A garantia de lock pressupõe os escritores usando
o protocolo de transação do módulo; SQL externo não é uma interface suportada para editar fichas.

Após COMMIT, retorna `200` com o DTO de `GET /api/produtos/:id`, sem quantidade de estoque ou campos internos.
As alterações aparecem em lista/detalhe e, para peixes com ficha, nos dois atalhos. Duplicidade de nome científico
é `409` e desfaz toda a edição. Dados inválidos são `400`; falhas inesperadas continuam `500` genérico.
Mantém o erro local `{ erro: "mensagem", detalhes?: { ... } }`, diferente de `{ erro: codigo, mensagem }` no PDF.
O PDF cita estoque no PATCH; este incremento o exclui por instrução expressa: saldo exige movimentação futura.

**Parser compartilhado:** limite explícito de 100 KiB de JSON (`413` acima do limite). Corpos comprimidos
são recusados com `415`. Em 29/10/2026, o lockfile foi atualizado para `body-parser@2.4.0`, corrigindo
GHSA-27r3-jxmh-p828; `inflate: false` e o limite continuam como defesa adicional, sem mudança do contrato.
Essa restrição vale também para as demais rotas que usam o parser global. JSON malformado mantém `400`.
O parser atua antes de sessão/rotas; portanto esses erros de corpo podem ocorrer antes do `401`.
Revisão de segurança e pendências de outros módulos: [`docs/seguranca-backend-2026-10-26.md`](docs/seguranca-backend-2026-10-26.md).

### Produtos — desativação administrativa implementada em 30/10/2026

`DELETE /api/produtos/:id` segue o PDF (páginas 1–2) e D-13: desativa, sem exclusão física.
Reutiliza `autenticar → exigirAdmin → exigirOrigem`, nessa ordem, e o mesmo `lerIdCatalogo` do PATCH.
O papel atual vem da sessão consultada no PostgreSQL, não de body/query/header. Origin deve ser exatamente
`CORS_ORIGIN`, incluindo em chamadas administrativas fora do navegador.

| Situação | Resposta |
|---|---|
| Produto ativo desativado por admin | `204`, corpo vazio e sem JSON |
| Produto inexistente, previamente inativo ou DELETE repetido | `404 { "erro": "Produto não encontrado" }` |
| ID inválido, com sessão/admin/Origin válidos | `400 { erro, detalhes: { id: ... } }` |
| Sem sessão válida, expirada/revogada ou conta inativa | `401` |
| Cliente autenticado, Origin ausente/null/diferente | `403` |
| Falha inesperada do banco | `500 { "erro": "Erro interno do servidor" }` |

Exemplo de requisição (sem corpo):

```http
DELETE /api/produtos/42
Origin: http://localhost:5173
Cookie: sid=<sessao-admin>
```

Só o ID numérico do caminho identifica o alvo. Corpo/query não controlam campos; eventual JSON válido é
ignorado pela operação, sujeito ao parser global de 100 KiB/sem compressão. Não envie `ativo`, estoque ou
DTO de produto nesta chamada. ID deve estar entre 1 e 2147483647, sem zeros à esquerda ou notação exponencial.
Erros de parser continuam podendo preceder `401`; a guarda administrativa precede a validação do ID.

A única escrita parametrizada altera `ativo=false` e `atualizado_em`, condicionada a `WHERE id=$1 AND ativo`.
Produto, categoria, preço, imagem, saldo, data de criação, todas as fichas e vínculos históricos permanecem.
Não há baixa/ajuste de estoque, reativação, alteração de venda nem tabela de movimentações criada nesta rota.
Uma falha desfaz a instrução inteira. Não é necessário abrir transação com múltiplas consultas para essa escrita única.

O lock do UPDATE serializa com o `FOR NO KEY UPDATE` do PATCH e com outro DELETE. Se PATCH obtém o lock
primeiro, confirma a edição antes da desativação, que preserva seus novos valores; se DELETE confirma primeiro,
PATCH reavalia o estado e retorna `404`, sem editar a ficha ou reativar o produto. Dois DELETEs concorrentes
produzem um `204` e um `404`. Chamadas repetidas não modificam novamente o timestamp. Leituras que começam
depois do commit excluem o inativo; uma leitura em andamento pode observar seu snapshot anterior.

Após sucesso, o produto sai de listagens/detalhes/totais públicos, inclusive os dois atalhos de peixes. Os DTOs
restantes não mudam. Um cliente HTTP deve tratar `204` sem chamar `response.json()` e atualizar sua lista/contagem.
Repetir pode retornar `404` com o mesmo efeito final de ausência pública. Acesso administrativo a inativos e
reativação foram implementados posteriormente no Ciclo 2 descrito acima. O frontend do Ciclo 1 já liga suas
consultas reais à API; não foi modificado nesta tarefa.

Mantém-se o formato local `{ erro: mensagem, detalhes? }`, diferente de `{ erro: codigo, mensagem }` do PDF.
Os testes HTTP e PostgreSQL cobrem guardas, IDs, 11 fichas, legado sem ficha, dados históricos, visibilidade,
contagens, repetição, falhas reais e as duas ordens de PATCH/DELETE. Decisão D-42 e relatório da rodada em
[`docs/homologacao-delete-produtos-2026-10-30.md`](docs/homologacao-delete-produtos-2026-10-30.md).

### Produtos — detalhe público implementado em 25/10/2026

`GET /api/produtos/:id` consulta o produto ativo e sua ficha técnica no PostgreSQL, conforme a página 2 do
`API_Aquarilandia_Rotas.pdf` (referência histórica não distribuída neste repositório). O ID é o mesmo inteiro numérico da listagem,
entre 1 e 2147483647 (`SERIAL`). IDs textuais, zero, negativos, decimais, notação exponencial, espaços e zeros
à esquerda retornam `400 { erro, detalhes: { id: ... } }`, sem consultar o banco. Não há fallback para mocks.

Exemplo ilustrativo de resposta `200` para `GET /api/produtos/42`:

```json
{
  "id": 42,
  "categoriaId": 2,
  "categoria": "aquarios",
  "nome": "Aquário 40 L",
  "descricao": null,
  "marca": null,
  "preco": 24990,
  "imagemUrl": null,
  "emEstoque": true,
  "ficha": {
    "tipo": "aquarios",
    "dados": {
      "volumeLitros": 40,
      "comprimentoCm": 50,
      "larguraCm": 25,
      "alturaCm": 32,
      "material": "vidro",
      "tipoAgua": "doce"
    }
  }
}
```

**Formato:** objeto direto, sem envelope. Os campos básicos são exatamente os de `ProdutoPublico` da listagem,
com preço em centavos e `emEstoque = estoque > 0`. O único campo adicional é `ficha`, que é `null` ou
`{ tipo, dados }`. `tipo` é o slug da categoria; os campos de `dados` são uma seleção explícita da tabela
correspondente, convertidos para camelCase. `NUMERIC`/`INTEGER` são números JSON, booleanos são booleanos e
campos opcionais preservam `null`. Enums mantêm os valores do schema. Não são expostos `produto_id`, saldo
quantitativo, `ativo`, datas ou outras colunas internas, mesmo que uma tabela ganhe novas colunas.

| Categoria / tabela | Campos de `ficha.dados` |
|---|---|
| `peixes` | `nomeCientifico`, `origem`, `tipoAgua`, `tamanhoAdultoCm`, `tempMinC`, `tempMaxC`, `phMin`, `phMax`, `aquarioMinLitros`, `temperamento`, `nivelNatacao`, `cardumeMinimo`, `dieta`, `dificuldade` |
| `aquarios` | `volumeLitros`, `comprimentoCm`, `larguraCm`, `alturaCm`, `material`, `tipoAgua` |
| `filtros` | `tipo`, `vazaoLh`, `aquarioMaxLitros`, `potenciaW`, `voltagem`, `midiasInclusas` |
| `bombas` | `tipo`, `vazaoLh`, `alturaMaxM`, `saidas`, `potenciaW`, `voltagem` |
| `iluminacao` | `tecnologia`, `potenciaW`, `comprimentoCm`, `espectro`, `temperaturaCorK`, `voltagem` |
| `termostatos` | `potenciaW`, `aquarioMinLitros`, `aquarioMaxLitros`, `tempMinC`, `tempMaxC`, `ajustavel`, `voltagem` |
| `racoes` | `formato`, `pesoG`, `tipoAgua`, `indicadaPara` |
| `condicionadores` | `tipo`, `volumeMl`, `dosagem`, `principioAtivo`, `tipoAgua` |
| `substratos` | `tipo`, `pesoKg`, `granulometriaMm`, `cor`, `alteraPh` |
| `plantas` | `nome`, `posicao`, `iluminacaoExigida`, `precisaCo2`, `crescimento`, `dificuldade`, `tempMinC`, `tempMaxC` |
| `decoracoes` | `material`, `materialNatural`, `comprimentoCm`, `larguraCm`, `alturaCm`, `seguroMarinho` |

Unidades seguem os nomes dos campos: cm, L, L/h, m, W, K, g, kg e ml. `granulometriaMm` permanece texto
(por exemplo, `"1-3 mm"`), conforme o schema. `plantas.nome` permanece `ficha.dados.nome`; não é convertido
em nome científico sem definição no modelo. Tipos e nulabilidade: `src/modulos/catalogo/ficha.types.ts`.

**Ausência de ficha:** acessórios não têm tabela própria. O schema também não obriga que um produto de uma
categoria especializada tenha sua linha de detalhe. Nesses casos, ou para uma categoria sem mapeamento,
o produto ativo retorna `200` com `ficha: null`. Não são inventados dados e a ausência de ficha não torna o
produto inexistente. A validação de completude no futuro cadastro continua pendente, sem alterar o schema agora.

**Categoria e acesso:** a seleção da ficha usa o slug da categoria vinculada ao produto, nunca a query.
Uma ficha indevidamente associada em outra tabela é ignorada. Produto inexistente ou inativo retorna o mesmo
`404 { "erro": "Produto não encontrado" }` nas consultas públicas, mesmo com ficha ou cookie de admin.
Desde o Ciclo 2, `incluir_inativos=true` seleciona a leitura administrativa e exige sessão/admin (`401`/`403`).
A leitura usa uma única consulta, `p.id = $1 AND p.ativo`; falha do banco retorna o `500` genérico existente.

**Diferenças frente ao PDF:** o PDF exige ficha, mas não nomeia seu campo ou define ausência; o envelope
`ficha: { tipo, dados } | null` é a decisão deste incremento. O PDF lista `200/404` para detalhe; adotamos também
`400` para ID inválido, coerente com a API local. Os erros continuam com `AppError`/`errorHandler` no formato
`{ erro, detalhes? }`, em vez de `{ erro: codigo, mensagem }`. Nenhuma mudança global de erros foi feita.

**Consumidores e pendências:** desde o Ciclo 1, detalhe e listagens existentes usam a API, com IDs numéricos
sem fallback. O Ciclo 2 reconstrói o carrinho a partir do detalhe público, descartando IDs legados textuais.
Os atalhos de peixes seguem as regras abaixo; imagens por upload e movimentações de estoque continuam fora deste ciclo.

### Peixes — atalhos públicos implementados em 25/10/2026

Conforme a página 3 do `API_Aquarilandia_Rotas.pdf` (referência histórica não distribuída neste repositório), peixe é produto da categoria
`peixes`; não existe um ID ou cadastro público separado. `GET /api/peixes` e `GET /api/peixes/:id` consultam
`produtos`, `categorias` e `peixes`, exigindo produto ativo, slug `peixes` e ficha existente (`INNER JOIN`).

**DTO das duas rotas:** cada item da lista e o objeto do detalhe são `PeixePublico`: os mesmos campos básicos
de produto mais `ficha: { tipo: "peixes", dados: ... }`, completa e não nula. O detalhe é idêntico ao objeto
obtido por `GET /api/produtos/:id` para esse produto. As projeções SQL de produto/ficha e a validação do ID são
compartilhadas para evitar divergências. `preco` está em centavos e `emEstoque` deriva de `estoque > 0`.
Um produto ativo com saldo zero continua aparecendo com `emEstoque: false`.

Exemplo ilustrativo de objeto retornado por `GET /api/peixes/42`:

```json
{
  "id": 42,
  "categoriaId": 1,
  "categoria": "peixes",
  "nome": "Betta",
  "descricao": null,
  "marca": null,
  "preco": 2000,
  "imagemUrl": null,
  "emEstoque": true,
  "ficha": {
    "tipo": "peixes",
    "dados": {
      "nomeCientifico": "Betta splendens",
      "origem": null,
      "tipoAgua": "doce",
      "tamanhoAdultoCm": 6.5,
      "tempMinC": 24.5,
      "tempMaxC": 28.5,
      "phMin": 6,
      "phMax": 7.5,
      "aquarioMinLitros": 20,
      "temperamento": "semi_agressivo",
      "nivelNatacao": null,
      "cardumeMinimo": 1,
      "dieta": null,
      "dificuldade": "iniciante"
    }
  }
}
```

A lista usa `{ "itens": [ ...objetos com esse mesmo DTO... ], "total": 0 }`; o exemplo acima não descreve
um registro de seed. `total` é o número de peixes públicos com ficha que atendem a **todos** os filtros,
antes da paginação. Ordem fixa por nome crescente e, em caso de empate, ID crescente. Página além do fim
retorna `itens: []` preservando o total filtrado. Página e total usam o mesmo snapshot de uma consulta.

| Parâmetro | Semântica e validação |
|---|---|
| `pagina`, `limite` | Inteiros positivos sem zeros à esquerda, padrões 1/20, máximo 100 itens e deslocamento seguro; mesmo padrão das outras listas. |
| `temperatura` | °C; `temp_min_c <= valor <= temp_max_c`, inclusivo. Decimal finito de -999.9 a 999.9, intervalo representável no schema `NUMERIC(4,1)`. |
| `ph` | `ph_min <= valor <= ph_max`, inclusivo; decimal de 0 a 14. Zero é filtro válido. |
| `tamanho_max` | Adulto com `tamanho_adulto_cm <= valor`, em cm; decimal maior que zero e até 9999.9, conforme `NUMERIC(5,1)`. |
| `aquario_litros` | `aquario_min_litros <= valor`, em litros; inteiro de 1 a 2147483647. Verifica apenas o volume mínimo da ficha. |
| `dificuldade` | `iniciante`, `intermediario` ou `avancado`. |
| `temperamento` | `pacifico`, `semi_agressivo` ou `agressivo`. |
| `tipo_agua` | `doce`, `salobra` ou `marinho`. |
| `em_estoque` | Extensão pública de 02/11/2026: somente `true` ou `false`, sem repetições. `true` exige `produtos.estoque > 0`; `false` exige saldo zero. Omitido preserva ambos. Aplicado antes de `total` e da paginação, sem ampliar acesso a inativos ou produtos sem ficha. |
| `busca` | Após `trim`, 1–150 caracteres; trecho do nome popular (`produtos.nome`) **ou** científico (`peixes.nome_cientifico`), sem diferenciar caixa. Não busca descrição/marca nem remove acentos. |

Decimais usam ponto, sem notação exponencial ou vírgula. A consulta não arredonda os filtros à precisão
armazenada: por exemplo, `24.49` não atende a uma faixa iniciada em `24.5`. Temperaturas negativas são
valores de consulta permitidos pelo tipo SQL, não recomendações de manutenção. Curingas `%`, `_` e `!` na
busca são texto literal. Valores repetidos, vazios, inválidos ou parâmetros não previstos retornam `400`
antes de consultar o banco. Não há aliases legados `filtros=doce,disp`, `tipoAgua`, `facil` ou `salgada`.
Todos os valores usam parâmetros SQL; não há seleção de categoria ou ordenação por texto livre.

**Ficha ausente e acesso:** produto da categoria `peixes` sem linha de ficha é omitido da lista/total e retorna
`404 { "erro": "Peixe não encontrado" }` em `/api/peixes/:id`. O detalhe genérico de produto continua retornando
`200` com `ficha: null`; essa diferença é intencional. ID inexistente, produto inativo ou de outra categoria
também retorna `404` no atalho, inclusive se houver uma linha de peixe indevidamente vinculada a esse produto.
Cookie, `categoria` ou `incluir_inativos` na query do detalhe não ampliam acesso. Na listagem, esses parâmetros
não previstos retornam `400`. IDs seguem a mesma validação numérica de produtos (1 a 2147483647).

**Erros e consumidores:** preservados `AppError`/`errorHandler`, `400 { erro, detalhes }`, `404 { erro }` e
`500 { "erro": "Erro interno do servidor" }`. O formato do PDF `{ erro: codigo, mensagem }` continua pendente;
o `400` para ID inválido segue a convenção local, embora o PDF só liste `200/404` para o detalhe. Os mocks de
peixes do backend e seus tipos antigos foram removidos após verificar seus únicos consumidores no catálogo.
Desde o Ciclo 1, o frontend consulta essas rotas com IDs numéricos e centavos, sem fallback para mocks.
A vitrine consulta `GET /api/peixes?em_estoque=true&pagina=1&limite=3`: seleção/ordenação nome-ID no
PostgreSQL, no máximo três fichas por resposta, sem baixar todas as páginas. Lista e detalhe de peixes
não dependem da chamada HTTP de metadados de categorias. A categoria exibida nesses atalhos é “Peixes”,
derivada do slug estrutural; o menu continua exibindo os nomes vindos de `/api/categorias` e seus próprios erros.
Preço e ordenações não disponíveis na API de peixes ainda usam filtragem local sobre todas as páginas.
`em_estoque` não consta no PDF: é uma extensão compatível para corrigir a consulta da vitrine; DTO, acesso,
paginação e comportamento sem esse filtro permanecem iguais. O seed cria categorias, mas nenhum produto/ficha;
sem registros reais, os atalhos retornam vazio/404. Produto sem saldo não é destacado; não se cria estoque
ou produto fictício para preencher a seção. API indisponível produz erro com retry, sem lista substituta.

---

### Orçamentos — acesso administrativo corrigido em 26/10/2026

Somente `POST /api/orcamentos` é público. O router registra esse POST antes de uma guarda comum
`autenticar, exigirAdmin`; consultas e demais caminhos do módulo passam pela sessão e papel atual do banco.
Na versão combinada, público significa **sem sessão**: o POST também exige `Origin = CORS_ORIGIN`, conforme
a política do Backend 2. Origin ausente, `null` ou diferente retorna `403` antes da criação. O navegador envia
esse header; os exemplos e clientes de teste precisam informá-lo. CORS com credenciais permanece separado
da autorização. Os services atuais do frontend ainda simulam o envio, sem chamar a API.
Sem sessão válida: `401`; cliente autenticado: `403`. Não há papel vindo do body/query/header, nem dependência
de CORS ou de esconder botões no frontend. GET não exige Origin; futuras escritas administrativas deverão
aplicar também a convenção de `exigirOrigem` quando seus handlers forem implementados.

| Rota do PDF (com prefixo local) | Estado após esta correção |
|---|---|
| `POST /api/orcamentos` | Implementado, sem sessão e com Origin válido, `201`; mantém as validações atuais. |
| `GET /api/orcamentos` | Implementado, somente admin, `200` com array do DTO abaixo. |
| `GET /api/orcamentos/:id` | Guarda administrativa aplicada; handler ausente, admin recebe `404`. |
| `PATCH /api/orcamentos/:id` | Guarda administrativa aplicada; status/resposta ainda não implementados, admin recebe `404`. |
| `DELETE /api/orcamentos/:id` | Guarda administrativa aplicada; exclusão ausente, admin recebe `404`. |

Os caminhos incompletos também respondem `401`/`403` antes de chegar ao `404`. HEAD da listagem herda a mesma
autorização do GET. Não foram criados cadastro separado, resposta, edição ou exclusão de orçamentos.

```json
[
  {
    "id": "uuid-do-orcamento",
    "criadoEm": "2026-10-26T20:00:00.000Z",
    "nome": "Pessoa de exemplo",
    "telefone": "32999999999",
    "servico": "Manutenção",
    "mensagem": "Quero um orçamento."
  }
]
```

A listagem projeta explicitamente somente `id`, `criadoEm`, `nome`, `telefone`, `servico` e `mensagem`
(opcional, omitida se ausente). São os dados necessários para identificar e atender a solicitação; metadados
internos, sessão e credenciais não fazem parte do DTO. A resposta administrativa envia `Cache-Control: no-store`.
Erros de sessão/permissão contêm apenas a mensagem genérica existente; falhas inesperadas retornam `500` genérico.
Mudanças de papel, conta inativa e revogação de sessão no banco são respeitadas na próxima requisição.

**Limites desta correção:** orçamentos continuam em memória; formato de array legado foi preservado. Persistência,
detalhe, status/resposta, exclusão, filtro `status`, paginação/envelope `{ itens, total }` do PDF e rate limit
continuam pendentes. Não há campos de status/resposta inventados. O POST mantém seu `422` de validação e os
erros mantêm `{ erro: mensagem, detalhes? }`, em vez de `{ erro: codigo, mensagem }` do PDF.
As requisições manuais em `http/clientes-vendas.http` foram ajustadas para refletir o acesso administrativo.

### Orçamentos — persistência, listagem paginada e status implementados em 01/11/2026

Os orçamentos ficam na tabela `orcamentos` (`db/init/15_orcamentos.sql`, D-05), com `id` numérico. Deixam de valer,
da seção acima: o array em memória, o id UUID, o formato de array da listagem e o `404` do `PATCH /:id`.
Continuam valendo a guarda comum `autenticar, exigirAdmin` depois do POST (D-41), o `Cache-Control: no-store`
nas respostas administrativas e o `403` de Origin no POST.

| Rota | Contrato |
|---|---|
| `POST /api/orcamentos` | Público, com Origin. `201` com o orçamento criado (DTO abaixo, `status` sempre `novo`). Rate limit de 5 pedidos por hora por IP, contando os que deram certo: o 6º → `429`. |
| `GET /api/orcamentos` | Admin. `200` com `{ dados, total, pagina, limite }` (seção 4), do mais recente para o mais antigo. `?status=` e `?busca=` opcionais. Busca literal por nome, telefone ou serviço, até 120 caracteres; combina com status e paginação. |
| `PATCH /api/orcamentos/:id` | Admin, com Origin. Body parcial com `nome`, `telefone`, `servico`, `mensagem` e/ou `status`. Campos omitidos são preservados; `id` e datas são ignorados. As validações dos dados são as mesmas do POST; mensagem vazia limpa o campo. `200` com o orçamento. |
| `GET` e `DELETE /api/orcamentos/:id` | Continuam ausentes, atrás da guarda (`401`/`403`, e `404` para admin). |

```json
{
  "id": 1,
  "nome": "Pessoa de exemplo",
  "telefone": "32999999999",
  "servico": "Manutenção",
  "mensagem": null,
  "status": "novo",
  "criadoEm": "2026-11-01T03:00:00.000Z",
  "atualizadoEm": "2026-11-01T03:00:00.000Z"
}
```

- `telefone` é salvo e devolvido só com dígitos (antes voltava como digitado, com máscara).
- `mensagem` vazia ou ausente → `null` (antes era omitida).

## 5. Erros

Sempre lançar `AppError` (de `utils/AppError.ts`). Nunca responder erro manualmente no controller.

```ts
throw new AppError('Cliente não encontrado', 404)
throw new AppError('Dados inválidos', 422, { email: 'E-mail inválido.' })
```

Formato da resposta (já feito pelo `errorHandler`):
```json
{ "erro": "Dados inválidos", "detalhes": { "email": "E-mail inválido." } }
```

| Status | Quando |
|---|---|
| `400` | Requisição malformada (id não numérico, query inválida, JSON malformado no body) |
| `401` | Sem login, sessão expirada ou credenciais inválidas |
| `403` | Logado, mas sem permissão (cliente em rota de admin) |
| `404` | Recurso não existe (ou está `ativo = false`) |
| `409` | Conflito de regra: e-mail já cadastrado, estoque insuficiente, venda já cancelada |
| `422` | Validação de campos do body — `detalhes` com uma mensagem por campo |
| `429` | Muitas tentativas (rate limit) |
| `500` | Erro inesperado (o handler já trata, não lance manualmente) |
| `502` | Gateway de pagamento indisponível |

Recurso de outro cliente responde **404** (não 403), para não confirmar que ele existe.

- Mensagens em português, para o usuário final, terminando com ponto em `detalhes`.
- Chaves de `detalhes` = nome do campo no body (camelCase). Em itens de lista: `"itens.0.quantidade"`.
- O Express 5 já repassa erros de funções `async` para o `errorHandler` — **não precisa de `try/catch` no controller**.
- Erros inesperados respondem `500` genérico e não são copiados inteiros ao log. Desde o Ciclo 0, o handler
  registra somente a mensagem fixa e um código SQLSTATE de cinco letras/dígitos maiúsculos, ou
  `NAO_CLASSIFICADO`. Mensagem original, stack, detalhe SQL, parâmetros, senha, cookie e token ficam de fora.
  A mesma função `utils/registrarErro.ts` atende o pool e falhas inesperadas do script criar-admin, com
  contexto fechado (`api`, `pool`, `criar-admin`). O script informa só o ID no sucesso, sem imprimir email.
  Isso reduz o diagnóstico disponível; uma evolução de observabilidade deve manter a redação de dados.

---

## 6. Validação

- Fica no **service**, numa função `validar<Algo>` privada do arquivo (ver `orcamento.service.ts`).
- Junta **todos** os erros em `Record<string, string>` e lança um único `AppError(…, 422, erros)`.
- Normaliza antes de salvar: `trim()`, telefone só dígitos, e-mail em minúsculo.
- Conversão de `req.params`/`req.query` (string → number etc.) fica no controller, usando helpers de `utils/validacao.ts` (ex.: `idParam(req.params.id)` que lança `400` se não for inteiro positivo).

### Regras do cadastro de cliente

| Campo | Normalização | Regra | Mensagem |
|---|---|---|---|
| `nome` | `trim` | 2 a 120 caracteres | Digite seu nome (pelo menos 2 letras). |
| `email` | `trim` + minúsculas | um `@`, algo antes, domínio com ponto, sem espaços, até 160 caracteres | Digite um e-mail válido. Exemplo: nome@email.com. |
| `senha` | nenhuma (não fazer `trim`) | 8 a 128 caracteres | A senha precisa ter pelo menos 8 caracteres. |
| `telefone` | só dígitos | exatamente 11 dígitos (celular com DDD) | Digite um celular com DDD. Exemplo: (32) 99999-0000. |
| `aceiteTermos` | — | exatamente `true` | Para criar a conta, aceite os termos de uso e a política de privacidade. |

- `POST /api/auth/cadastro` válido → `202 { mensagem }`, igual para conta nova e e-mail já cadastrado. Não devolve DTO nem cria sessão; em seguida faça login. A mensagem orienta login/recuperação, sem confirmar a existência da conta. Validação continua `422`.
- A `novaSenha` da redefinição de senha (seção 11) segue a mesma regra de `senha`.

### Orçamentos — implementado em 01/11/2026

`POST /api/orcamentos` lê só `nome`, `telefone`, `servico` e `mensagem`; `id`, `status`, `criadoEm` etc. são ignorados.

| Campo | Normalização | Regra | Mensagem |
|---|---|---|---|
| `nome` | `trim` | 2 a 120 caracteres | Digite seu nome (pelo menos 2 letras). |
| `telefone` | só dígitos | 10 ou 11 dígitos (com DDD) | Telefone incompleto. Exemplo: (32) 99999-0000 |
| `servico` | `trim` | um dos serviços de `data/servicos.ts` (`opcoesServico`) | Escolha um serviço da lista. |
| `mensagem` | `trim`; vazio → `null` | opcional, até 1000 caracteres | A mensagem pode ter até 1000 caracteres. |

- `?status=` do `GET` fora da lista → `400` `'Parâmetros inválidos'` com
  `{ status: 'Escolha um status válido: novo, em_atendimento ou concluido.' }`; `pagina`/`limite` seguem a seção 4.
- `PATCH /api/orcamentos/:id`: envie pelo menos um campo editável. `status` é obrigatório apenas quando nenhum dado da solicitação é enviado. Dados inválidos não alteram o registro. Body que não é objeto → `422` `{ body: 'Formato de dados inválido.' }`; `status` que não
  seja exatamente `novo`, `em_atendimento` ou `concluido` (sem `trim`) → `422`
  `{ status: 'Escolha um status válido: novo, em_atendimento ou concluido.' }`; `:id` inválido → `400`;
  inexistente → `404` `'Orçamento não encontrado.'`.

### Endereços do cliente — implementado em 31/10/2026

`POST /api/clientes/me/enderecos` exige os campos obrigatórios; o `PATCH .../:enderecoId` valida só os campos
enviados. Os dois leem só as 9 chaves abaixo: `id`, `clienteId`, `criadoEm` etc. são ignorados.

| Campo | Normalização | Regra | Mensagem |
|---|---|---|---|
| `apelido` | `trim`; vazio → `null` | opcional, até 40 caracteres | O apelido pode ter até 40 caracteres. |
| `cep` | só dígitos | exatamente 8 dígitos | Digite um CEP válido com 8 números. Exemplo: 36300-000. |
| `logradouro` | `trim` | 2 a 150 caracteres | Digite a rua (de 2 a 150 caracteres). |
| `numero` | `trim` | 1 a 10 caracteres | Digite o número (até 10 caracteres). Se não houver, use S/N. |
| `complemento` | `trim`; vazio → `null` | opcional, até 80 caracteres | O complemento pode ter até 80 caracteres. |
| `bairro` | `trim` | 2 a 80 caracteres | Digite o bairro (de 2 a 80 caracteres). |
| `cidade` | `trim` | 2 a 80 caracteres | Digite a cidade (de 2 a 80 caracteres). |
| `uf` | `trim` + maiúsculas | uma das 27 siglas | Escolha um estado válido. Exemplo: MG. |
| `principal` | — | opcional; exatamente `true` ou `false` (padrão `false`) | Valor inválido para endereço principal. |

- `PATCH` sem nenhum desses campos → `422` com `{ body: 'Informe pelo menos um campo do endereço para atualizar.' }`.
- No máximo 10 endereços por cliente: o 11º → `409` `'Você já tem 10 endereços cadastrados.'`.
- O primeiro endereço sempre vira principal; marcar outro como principal desmarca o anterior.
- `PATCH` com `principal: false` no principal → `422` com
  `{ principal: 'Para trocar o endereço principal, marque outro como principal.' }`.
- `DELETE` do principal → o endereço mais recente que sobrou vira o principal.
- Endereço de outro cliente ou inexistente → `404` `'Endereço não encontrado.'`; `:enderecoId` inválido → `400`.

### Dados da conta (`PATCH /api/clientes/me`) — senha atual para trocar o e-mail (D-47, 03/11/2026)

Lê só `nome`, `email` e `telefone` (regras do cadastro, acima), mais `senhaAtual` (sem `trim`) quando o `email` vem.
A `senhaAtual` só é exigida se o `email`, já normalizado, for **diferente** do atual: mandar o próprio e-mail
(inclusive em maiúsculas), ou só nome e telefone, não pede senha. Exige `Origin`.

| Status | Quando | Resposta |
|---|---|---|
| `200` | Dados atualizados | o cliente (mesmo formato do `GET /me`) |
| `401` | Sem login | `'Faça login para continuar.'` |
| `403` | Header `Origin` ausente ou diferente | `'Origem da requisição não permitida.'` |
| `409` | E-mail de outra conta (conferido depois da senha) | `'Não foi possível salvar as alterações.'` com `{ email: 'Este e-mail já está cadastrado.' }` |
| `422` | Body que não é objeto | `{ body: 'Formato de dados inválido.' }` |
| `422` | Nenhum dos três campos | `{ body: 'Informe pelo menos um campo para atualizar: nome, e-mail ou telefone.' }` |
| `422` | Campo fora da regra | uma mensagem por campo (tabela do cadastro) |
| `422` | E-mail novo sem `senhaAtual` (ou vazia) | `{ senhaAtual: 'Digite sua senha atual para trocar o e-mail.' }` |
| `422` | `senhaAtual` errada (ou com mais de 128 caracteres) | `{ senhaAtual: 'Senha atual incorreta.' }` |
| `429` | Só com `email` no body: limite compartilhado com `PATCH /me/senha` e `DELETE /me` (5 respostas de erro em 15 min) | `'Muitas tentativas…'` |

Quando o e-mail muda, a gravação e a exclusão dos links de recuperação pendentes vão juntas numa transação, e
depois um aviso ("Aquarilândia: seu e-mail foi alterado", sem o e-mail novo e sem link) vai para o e-mail **antigo**.

### Recuperação de senha — implementado em 03/11/2026

Regras na seção 11 e na D-09. As duas rotas exigem `Origin`.

**`POST /api/auth/esqueci-senha`** — body `{ email }` (`trim` + minúsculas).

| Status | Quando | Resposta |
|---|---|---|
| `202` | E-mail com formato válido, **exista a conta ou não** | `{ mensagem: 'Se este e-mail estiver cadastrado, você receberá um link para criar uma senha nova.' }` |
| `403` | Header `Origin` ausente ou diferente | `'Origem da requisição não permitida.'` |
| `422` | Body que não é objeto | `{ body: 'Formato de dados inválido.' }` |
| `422` | E-mail ausente ou mal formado | `{ email: 'Digite um e-mail válido. Exemplo: nome@email.com.' }` |
| `429` | 4º pedido em 1 hora do mesmo IP **ou** para o mesmo e-mail (contam todos os pedidos, inclusive os `202` e `422`) | `'Muitas tentativas…'` |

**`POST /api/auth/redefinir-senha`** — body `{ token, novaSenha }`. `novaSenha` sem `trim`, regra da `senha` do cadastro.

| Status | Quando | Resposta |
|---|---|---|
| `204` | Senha trocada; todos os links e todas as sessões da conta apagados (o frontend manda a pessoa para o login) | sem corpo |
| `400` | Token ausente, fora do formato, inexistente, vencido ou já usado; conta desativada ou anonimizada | `'Link inválido ou expirado.'` (sempre a mesma) |
| `403` | Header `Origin` ausente ou diferente | `'Origem da requisição não permitida.'` |
| `422` | Body que não é objeto | `{ body: 'Formato de dados inválido.' }` |
| `422` | `novaSenha` fora da regra | `{ novaSenha: 'A senha precisa ter pelo menos 8 caracteres.' }` |
| `429` | 11º pedido em 1 hora do mesmo IP (contam todos os pedidos) | `'Muitas tentativas…'` |

### Apagar a conta (`DELETE /api/clientes/me`) — implementado em 31/10/2026

Body `{ senha }` (a senha atual, sem `trim`). Anonimiza a conta (D-23): ver seção 11.

| Status | Quando | Resposta |
|---|---|---|
| `204` | Conta anonimizada; o cookie `sid` é limpo | sem corpo |
| `401` | Sem login | `'Faça login para continuar.'` |
| `403` | Conta de admin | `'Contas de administrador não podem ser apagadas por aqui.'` |
| `403` | Header `Origin` ausente ou diferente | `'Origem da requisição não permitida.'` |
| `409` | Venda em `aguardando_pagamento`, `paga`, `em_separacao`, `enviada`, `pronta_retirada` ou `cancelamento_solicitado` | `'Você tem compras em andamento. Aguarde a entrega ou cancele antes de apagar a conta.'` |
| `422` | Body que não é objeto | `{ body: 'Formato de dados inválido.' }` |
| `422` | `senha` vazia ou ausente | `{ senha: 'Digite sua senha para confirmar.' }` |
| `422` | `senha` errada (ou com mais de 128 caracteres) | `{ senha: 'Senha incorreta.' }` |
| `429` | Rate limit compartilhado com `PATCH /me/senha`: 5 respostas de erro em 15 min, somando as duas rotas | `'Muitas tentativas…'` |

### Admin de clientes (`/api/clientes`) — implementado em 02/11/2026

As quatro rotas ficam atrás da guarda única depois das `/me` (seção 3): sem login → `401`
`'Faça login para continuar.'`; cliente → `403` `'Acesso permitido somente para administradores.'`.
Todas as respostas `200` vão com `Cache-Control: no-store` (dados pessoais, como na D-41). Nenhuma traz `senha_hash`.
`:id` que não é inteiro positivo → `400` `'Id inválido.'`.

**`GET /api/clientes`** — lista paginada (seção 4: `{ dados, total, pagina, limite }`), ordenada por
`criadoEm` decrescente e depois `id` decrescente. Nunca lista contas anonimizadas.

| Query | Regra | Erro (`400` `'Parâmetros inválidos'`) |
|---|---|---|
| `papel` | `cliente` (padrão) ou `admin`, exatamente | `{ papel: 'Use cliente ou admin.' }` |
| `busca` | `trim`; vazio = sem filtro; até 100 caracteres; procura em `nome` **ou** `email`, sem diferenciar maiúsculas; `%`, `_` e `\` são texto literal (`50%` acha só quem tem "50%") | `{ busca: 'A busca pode ter até 100 caracteres.' }`; repetida (`?busca=a&busca=b`) → `{ busca: 'Informe um único texto de busca.' }` |
| `pagina`, `limite` | seção 4 (padrão 1 e 20, máximo 100) | mensagens da seção 4 |

Cada item: `id`, `nome`, `email`, `telefone`, `papel`, `ativo`, `criadoEm` e `quantidadeVendas` (todas as vendas
do cliente, em qualquer status; `0` se não tiver nenhuma).

**`GET /api/clientes/:id`** — os campos do cliente (`id`, `nome`, `email`, `telefone`, `papel`, `ativo`, `criadoEm`,
`atualizadoEm`, `anonimizadoEm`), mais:
- `enderecos`: os endereços do cliente (mesmo formato de `GET /me/enderecos`);
- `totalVendas`: quantidade de vendas do cliente, em qualquer status;
- `totalGasto`: soma do `total` (centavos) das vendas em `paga`, `em_separacao`, `enviada`, `pronta_retirada` ou
  `entregue`. Ficam fora `aguardando_pagamento` (não pago), `cancelamento_solicitado` (estorno em andamento) e `cancelada`.

Mostra também desativados e anonimizados (anonimizado: `nome` `'Cliente removido'`, `email` e `telefone` `null`,
`anonimizadoEm` preenchido, sem endereços). Inexistente → `404` `'Cliente não encontrado.'`.

**`PATCH /api/clientes/:id`** — body `{ ativo }`; só o `ativo` é lido, as outras chaves são ignoradas. Exige `Origin`.

| Status | Quando | Resposta |
|---|---|---|
| `200` | Ativo alterado; pedir o estado atual devolve o cliente sem gravar nada | o cliente (campos do detalhe, sem `enderecos`/totais) |
| `403` | Header `Origin` ausente ou diferente | `'Origem da requisição não permitida.'` |
| `404` | Inexistente ou anonimizado | `'Cliente não encontrado.'` |
| `409` | Conta de admin (outro admin ou o próprio) | `'Não é possível alterar uma conta de administrador.'` |
| `422` | Body que não é objeto | `{ body: 'Formato de dados inválido.' }` |
| `422` | `ativo` que não seja exatamente `true` ou `false` (`'false'`, `0`, `null` ou ausente) | `{ ativo: 'Informe true ou false.' }` |

Desativar apaga, na mesma transação, todas as sessões e os tokens de recuperação de senha do cliente: ele é
deslogado na hora e o login responde `401` até ser reativado. Reativar não devolve as sessões antigas.

**`DELETE /api/clientes/:id`** — anonimiza o cliente (D-23, o mesmo núcleo do `DELETE /me`, sem pedir senha),
inclusive se estiver desativado. Exige `Origin`.

| Status | Quando | Resposta |
|---|---|---|
| `204` | Conta anonimizada (endereços, sessões e tokens apagados; vendas mantidas) | sem corpo |
| `403` | Header `Origin` ausente ou diferente | `'Origem da requisição não permitida.'` |
| `404` | Inexistente ou já anonimizado | `'Cliente não encontrado.'` |
| `409` | Conta de admin (outro admin ou o próprio) | `'Não é possível alterar uma conta de administrador.'` |
| `409` | Venda em andamento (mesmos status do `DELETE /me`) | `'Este cliente tem compras em andamento. Aguarde a entrega ou o cancelamento antes de remover a conta.'` |

### Frete e vendas — `POST /api/frete/calcular` (#28) e `POST /api/vendas` (#30, #31), implementados em 05/11/2026

**Atualização de 17/11:** [unidade obrigatória na retirada e serviços por embalagem](docs/entrega-logistica-2026-11-17.md).
O cálculo por faixas de CEP abaixo descreve o legado de development/test; produção usa `FRETE_TRANSPORTE_JSON`.
`servicoFreteId` seleciona uma modalidade cotada pelo backend, e `unidadeRetirada` seleciona Centro nas novas vendas (snapshots antigos são preservados).

As duas rotas validam o body com as mesmas funções (`modulos/vendas/venda.validacao.ts`) e calculam o frete com a
mesma `calcularFrete` (D-29). Só as chaves abaixo são lidas: `precoUnitario`, `subtotal`, `frete`, `total`,
`status`, `clienteId` e qualquer outra são ignoradas (seção 11). Preço sempre de `produtos.preco`.

**Itens (as duas rotas):** `itens` com 1 a 30 posições, cada uma `{ produtoId, quantidade }`; `produtoId` inteiro
de 1 a 2147483647 e `quantidade` inteira de 1 a 50. O mesmo produto em mais de um item é **somado**, e a soma também
vai até 50. Os erros apontam o índice do item no body; num produto repetido, o **primeiro** índice em que ele apareceu.

| Situação | Status | `detalhes` |
|---|---|---|
| Body que não é objeto | `422` | `{ body: 'Formato de dados inválido.' }` |
| `itens` ausente, vazio ou com mais de 30 | `422` | `{ itens: 'Adicione de 1 a 30 produtos.' }` |
| `produtoId` inválido | `422` | `{ 'itens.0.produtoId': 'Produto inválido.' }` |
| `quantidade` fora de 1–50 (ou a soma do produto passando de 50) | `422` | `{ 'itens.0.quantidade': 'A quantidade precisa ser de 1 a 50.' }` |
| Produto que não existe ou está inativo | `422` | `{ 'itens.0.produtoId': 'Produto indisponível.' }` |
| Nem destino nem retirada, ou os dois juntos | `422` | `{ entrega: 'Escolha um endereço de entrega ou retirar na loja.' }` |
| `retirada` que não é `true`/`false` | `422` | `{ retirada: 'Informe true para retirar na loja ou false para entrega.' }` |
| Peixe vivo fora de São João del Rei (D-29) | `422` | `{ 'itens.0.produtoId': 'Este peixe só pode ser entregue em São João del Rei.' }` |
| Total acima de 2147483647 centavos | `422` | `{ itens: 'O valor da compra passou do limite. Divida em compras menores.' }` |

Erros de itens e de entrega saem juntos num `422` só.

**`POST /api/frete/calcular`** — pública (o carrinho cota antes do login), exige `Origin`, `limiteFrete`
(30 cotações por minuto por IP → `429`). Body: `itens` e **`cep`** (8 números; a máscara `36300-000` é aceita) **ou**
`retirada: true`. CEP inválido ou fora das faixas → `422 { cep: 'Informe um CEP válido com 8 números ou escolha retirar
na loja.' }`. Lê o catálogo sem trava (`buscarParaVenda` sem executor). `200`:

```json
{ "frete": 1000, "prazoDias": 1, "tipoEntrega": "propria", "subtotal": 4480, "total": 5480 }
```

`subtotal` e `total` são uma **estimativa** para o carrinho mostrar o valor: a venda recalcula tudo com os preços
do momento da compra.

**`POST /api/vendas`** — cliente logado (`autenticar`), exige `Origin` e o header **`Idempotency-Key`** (desde o Lote 9b).
Body: `itens`, **`enderecoId`** (um endereço salvo do próprio cliente, com `servicoFreteId` para o serviço escolhido) **ou** `retirada: true` com **`unidadeRetirada: "centro"`**, e **`totalEsperado`**
(centavos). Cria a venda em `aguardando_pagamento`, com `expira_em` = criação + 30 minutos, e baixa o estoque na mesma
transação (fluxo na seção 8). `201`:

```json
{
  "id": 42, "status": "aguardando_pagamento", "tipoEntrega": "propria",
  "subtotal": 6470, "frete": 1000, "total": 7470, "prazoEntregaDias": 1,
  "expiraEm": "2026-11-05T15:30:00.000Z", "criadoEm": "2026-11-05T15:00:00.000Z",
  "itens": [
    { "produtoId": 7, "nomeProduto": "Filtro X", "precoUnitario": 1990, "quantidade": 3, "subtotal": 5970 },
    { "produtoId": 9, "nomeProduto": "Ração Y", "precoUnitario": 500, "quantidade": 1, "subtotal": 500 }
  ],
  "entrega": {
    "cep": "36307000", "logradouro": "Rua A", "numero": "10", "complemento": null, "bairro": "Centro",
    "cidade": "São João del Rei", "uf": "MG", "destinatario": "Maria", "telefone": "32999990000"
  }
}
```

`itens` vem um por produto (repetidos somados), na ordem em que cada produto apareceu no body. `entrega` é `null` na
retirada (frete 0, nenhum `entrega_*` gravado). Destinatário e telefone são os da conta; o endereço é **copiado** para
a venda (D-12).

| Status | Quando | `erro` / `detalhes` |
|---|---|---|
| `201` | Venda criada, ou **repetição** da mesma `Idempotency-Key` com o mesmo pedido (header `Idempotent-Replayed: true`) | a venda |
| `400` | `Idempotency-Key` ausente ou fora do formato | `'Dados inválidos'`, `{ 'Idempotency-Key': 'Informe um UUID canônico em minúsculas (versão 1 a 8 e variante RFC).' }` |
| `401` | Sem login, ou conta desativada/anonimizada antes do pedido terminar | `'Faça login para continuar.'` |
| `403` | Sem `Origin` | `'Origem da requisição não permitida.'` |
| `404` | `enderecoId` inexistente ou de outro cliente | `'Endereço não encontrado.'` |
| `409` | A mesma `Idempotency-Key` já criou uma venda com **outro** pedido | `'Esta chave já foi usada em outra compra.'` |
| `409` | O total recalculado (preços do catálogo + frete) é diferente do `totalEsperado` | `'O valor da compra mudou desde a cotação. Confira o carrinho antes de finalizar.'`, `{ totalEsperado: 'O total agora é R$ 1.234,56.' }` |
| `409` | Já há 5 vendas em `aguardando_pagamento` ainda não vencidas (#31) | `'Você já tem 5 compras aguardando pagamento.'` |
| `409` | Falta estoque | `'Estoque insuficiente'`, `{ 'itens.<índice>.quantidade': 'Não temos essa quantidade em estoque.' }` |
| `422` | Os casos da tabela acima | — |
| `422` | `totalEsperado` ausente ou que não é inteiro de 0 a 2147483647 | `{ totalEsperado: 'Atualize o carrinho antes de finalizar a compra.' }` |
| `422` | Conta sem telefone | `{ telefone: 'Cadastre um celular na sua conta antes de finalizar a compra.' }` |
| `422` | CEP do endereço salvo fora das faixas de entrega | `{ enderecoId: 'Não entregamos no CEP deste endereço. Escolha outro endereço ou retire na loja.' }` |

- **`Idempotency-Key` (clique duplo e nova tentativa da rede):** UUID canônico em minúsculas, no mesmo formato do
  `POST /api/estoque/movimentacoes`. O frontend gera **um UUID por tentativa de finalizar a compra** e **reusa o
  mesmo** se repetir essa mesma compra (timeout, erro de rede, clique duplo). A chave é por cliente.
  - Mesma chave + mesmo pedido → `201` com a venda **já criada** e `Idempotent-Replayed: true`: nada é criado, o estoque
    não é baixado de novo e não há histórico novo. O corpo tem o mesmo formato da criação, com o estado **atual** da
    venda (o `status` pode já ser outro, ex.: `paga` ou `cancelada`). Vale também com 5 vendas abertas: a chave é
    conferida antes do limite.
  - "Mesmo pedido" = mesmo SHA-256 da forma canônica: itens somados e ordenados por `produtoId`, a entrega
    (`retirada` ou `enderecoId`) e o `totalEsperado`. A mesma compra com os itens em outra ordem é repetição.
  - Mesma chave + outro pedido → `409 'Esta chave já foi usada em outra compra.'`.
  - A mesma chave de **outro** cliente cria uma venda nova para ele (busca e `UNIQUE` por `cliente_id` + chave).
  - Tentativa recusada (409, 422, 404…) não grava nada: a chave continua livre e pode ser usada de novo.
- **`totalEsperado`:** o `total` da cotação (`POST /api/frete/calcular`) do mesmo carrinho e da mesma entrega. Ele
  **só confere**: o preço continua vindo só do catálogo. Se o total recalculado com os preços travados e o frete for
  diferente, `409` com o total novo em reais e **nada** é criado; o carrinho mostra o valor novo e o cliente confirma
  numa nova tentativa (com o `totalEsperado` novo). A cotação não lê `totalEsperado`.
- **Limite da #31:** no máximo 5 vendas `aguardando_pagamento` com `expira_em` no futuro por cliente. As vencidas
  não contam: a tarefa de expiração (#32, ligada desde o Lote 10 e com a reconsulta do Pix desde o Lote 11) as cancela
  em até 5 minutos depois da folga, ou as confirma se o Pix tiver sido pago. A contagem é feita depois da trava do
  cliente, então dois pedidos ao mesmo tempo não passam juntos do limite.
- **409 do estoque:** `baixarParaVenda` responde por `produtoId` (`itens.<produtoId>.quantidade` e
  `itensIndisponiveis`, D-50/D-51). A venda traduz cada `produtoId` para o primeiro índice do item no body antes de
  responder; o `produtoId` não aparece na resposta. Produto inativo nunca chega a esse 409: ele é recusado antes, com
  `422` `'Produto indisponível.'`.

### Compras do cliente (#33, #34, #37) e expiração das vendas (#32) — implementados em 09/11/2026

As três rotas respondem com `Cache-Control: no-store` (endereço, histórico e pagamento são dados pessoais) e não
exigem `Origin` (são leituras, como o `GET /me`). O dono vem **sempre** da sessão (`req.usuario.id`), nunca da URL
(D-08). As duas `/me/vendas` ficam **acima** da guarda do `clienteRoutes`; a `/:id/vendas`, **abaixo** dela (só admin).

**`GET /api/clientes/me/vendas`** — as compras do cliente logado, paginadas (seção 4: `{ dados, total, pagina, limite }`),
das mais recentes para as mais antigas (`criadoEm` decrescente e depois `id` decrescente).

| Query | Regra | Erro (`400` `'Parâmetros inválidos'`) |
|---|---|---|
| `status` | opcional; um dos valores do DOMAIN `status_venda` (`aguardando_pagamento`, `paga`, `em_separacao`, `enviada`, `pronta_retirada`, `entregue`, `cancelamento_solicitado`, `cancelada`), exatamente; repetido também é inválido | `{ status: 'Status inválido.' }` |
| `pagina`, `limite` | seção 4 (padrão 1 e 20, máximo 100) | mensagens da seção 4 |

Os erros de `status` e da paginação saem juntos num `400` só. Cada item:

```json
{ "id": 42, "status": "aguardando_pagamento", "total": 7470, "tipoEntrega": "propria",
  "quantidadeItens": 3, "resumo": "Filtro X e mais 2 itens", "criadoEm": "2026-11-09T15:00:00.000Z" }
```

- `quantidadeItens` = linhas de `itens_venda` (produtos diferentes da compra), não a soma das quantidades.
- `resumo` = o nome do **primeiro** item da compra (menor `id` de `itens_venda`, a ordem em que os produtos apareceram
  no `POST /api/vendas`): 1 item → `'Filtro X'`; 2 → `'Filtro X e mais 1 item'`; 3 ou mais → `'Filtro X e mais N itens'`.
  `null` só numa venda sem itens, que a API não cria.
- Uma consulta para a página inteira (sem N+1) e uma de contagem com o mesmo `WHERE`.

Sem login → `401` `'Faça login para continuar.'`.

**`GET /api/clientes/me/vendas/:id`** — a compra do cliente logado, no mesmo formato da resposta do `POST /api/vendas`
(itens e entrega), mais:

- `codigoRastreio`: o código dos Correios, ou `null`;
- `historico`: `[{ status, data }]` em ordem cronológica (desempate pelo `id`). **Sem** `origem`, quem mudou
  (`alterado_por_id`) nem `observacao`: são dados internos da loja;
- `pagamento`: **um** pagamento, ou `null` se a compra não tiver nenhum. É o `aprovado` mais recente **sem devolução
  pedida** (`estorno_solicitado_em` vazio); sem um aprovado assim, o mais recente de qualquer status (desempate pelo
  `id`). Um pagamento em dobro (devolvido ou com a devolução pedida) nunca aparece como o pagamento da compra.
  `{ status, metodo, criadoEm, mensagem }`: nunca ids do gateway, código Pix, valor, `status_detalhe` ou dados de
  estorno. A `mensagem` (#48) está na tabela de mensagens da seção "Pagamento Pix" abaixo.
- **Rede de proteção (Lote 11):** se a compra está `aguardando_pagamento` e tem um pagamento `pendente` com cobrança
  cuja última atualização tem mais de 20 s, o detalhe reconsulta a cobrança no gateway **antes** de responder (no
  máximo 1 consulta a cada 20 s por pagamento, mesmo com o frontend perguntando sem parar). Pago → a resposta já vem
  com `status: 'paga'`. Gateway fora → a resposta mostra o que o banco tem (`200`).

| Status | Quando | Resposta |
|---|---|---|
| `200` | Compra do cliente logado | a compra |
| `400` | `:id` que não é inteiro positivo | `'Id inválido.'` |
| `401` | Sem login | `'Faça login para continuar.'` |
| `404` | Inexistente **ou de outro cliente** (a mesma resposta: não confirma que existe) | `'Compra não encontrada.'` |

**`GET /api/clientes/:id/vendas`** (admin) — as compras de um cliente, com o mesmo formato, a mesma paginação e o
mesmo filtro `status` da `/me/vendas`. Encontra também contas desativadas e anonimizadas (o histórico de vendas de
uma conta anonimizada continua visível para a loja). A query é conferida antes de procurar o cliente.

| Status | Quando | Resposta |
|---|---|---|
| `400` | `:id` inválido / query inválida | `'Id inválido.'` / `'Parâmetros inválidos'` com `detalhes` |
| `401` / `403` | Sem login / cliente (a guarda do `clienteRoutes`) | `'Faça login para continuar.'` / `'Acesso permitido somente para administradores.'` |
| `404` | Cliente inexistente | `'Cliente não encontrado.'` |

**Expiração das vendas não pagas (#32, D-16)** — tarefa agendada do módulo `vendas` (`venda.tarefas.ts`), iniciada pelo
`server.ts` depois do `listen`. Não tem rota. Não roda com `NODE_ENV=test` (os testes chamam `executarExpiracao` direto).

- Roda a cada **5 minutos**, e uma primeira vez **30 s** depois de o servidor subir. Nunca duas rodadas ao mesmo tempo
  no mesmo processo; os timers não seguram o processo vivo (`unref`).
- Cada rodada pega até **100** vendas `aguardando_pagamento` com `expira_em <= clock_timestamp()` (as mais
  antigas primeiro; o resto fica para a rodada seguinte). Cinco minutos é a periodicidade, sem tolerância adicional
  depois do prazo de 30 minutos. O atraso até a próxima rodada não renova a venda.
- Antes de alterar estado, `podeExpirarSobLock` bloqueia a venda e revalida **estado e prazo**, com outra consulta
  usando o relógio do banco depois da espera. `now()` representaria o começo da transação. Se um pagamento ou
  cancelamento venceu a disputa, ou o candidato mudou de prazo, não há cancelamento nem crédito indevido.
  A reconsulta financeira abaixo permanece fora dos locks.
- **Reconsulta antes de cancelar (Lote 11):** se a venda tem um pagamento `pendente` com cobrança, a tarefa chama o
  mesmo `processarCobranca` do webhook antes de cancelar. Pago → a venda vira `paga` e não é cancelada; Pix expirado →
  o pagamento vira `cancelado` e a venda é cancelada. Gateway fora → a venda **não** é cancelada nesta rodada (conta
  como erro e fica para a próxima), a não ser que tenha vencido há **mais de 1 hora**: aí é cancelada, e se o Pix tiver
  sido pago o webhook ou a próxima reconsulta faz a devolução.
- **Devolução de pagamento indevido (Lote 11):** depois da expiração e das limpezas, com uma trava própria, a mesma
  rodada tenta de novo até **50** pagamentos `aprovado` com `estorno_solicitado_em` e menos de 5 tentativas, cada um
  isolado (o erro num não para os outros). Inclui também conclusões locais pendentes: pagamento `estornado`, venda
  `cancelamento_solicitado`, pedido de estorno e cobrança vinculada, sem detalhe `pagamento indevido`/`estorno manual`.
  Nesse segundo caso, reconsulta e conclui localmente, sem novo pedido financeiro, inclusive com 5 tentativas.
  Ver "Pagamento Pix" abaixo.
- **Política financeira pendente de aprovação:** a retenção sob falha de reconsulta e o corte de uma hora
  são comportamentos existentes preservados; a resolução do pull não aprova nem altera essa exceção.
- Cada venda tem a **sua** transação: `aguardando_pagamento → cancelada` pelo `mudarStatus` (histórico com origem
  `sistema` e a observação `'Pagamento não recebido no prazo.'`) e `estoqueService.estornarVenda` na mesma transação —
  cancelada e estoque devolvido juntos, ou nenhum dos dois. A trava otimista (`WHERE status = 'aguardando_pagamento'`)
  faz a venda que foi paga ou cancelada nesse meio-tempo ficar como está, e impede duas rodadas (ou duas instâncias do
  servidor) de cancelar a mesma venda duas vezes; o `estornarVenda` também é idempotente.
- Venda sem baixa de estoque (dado inconsistente, ex.: inserida à mão): o `409 'Venda sem baixa original de estoque'`
  não desfaz o cancelamento (não havia estoque baixado a devolver) e vai para o log
  (`[expiracao] venda <id> sem baixa de estoque`). Qualquer outro erro desfaz só a transação daquela venda, conta como
  erro e vai para o log com um código curto (`[expiracao] venda <id>: <código>`), sem dados pessoais; as outras vendas
  seguem, e a venda que falhou é tentada de novo na próxima rodada.
- Revisão após o pull de 14/11/2026: criação, cancelamento e pagamentos de B2 estão incorporados da main,
  com as correções locais de expiração preservadas. Em 15/11/2026, a confirmação de estorno via webhook/reconsulta
  passou a compartilhar a conclusão transacional com a resposta do gateway, conforme o
  [relatório da correção](docs/estorno-confirmacao-2026-11-15.md). Não altera a política de expiração/pagamento tardio.
- Consolidação exclusiva de B1: as correções locais de expiração e seus testes foram transportados para uma
  worktree baseada na main atual. Não altera pagamentos nem a exceção financeira de uma hora.
  Evidências, matriz de responsabilidades e pendências: [consolidação B1](docs/consolidacao-backend1-2026-11-14.md).
- **Limpezas**, na mesma rodada: `authService.limparSessoesVencidas()` e `authService.limparTokensVencidos()` apagam as
  linhas de `sessoes` e de `tokens_recuperacao_senha` com `expira_em` no passado. Elas já não valiam (as consultas
  conferem `expira_em > now()`); apagar só impede que as tabelas cresçam para sempre. A tarefa chama o service do auth,
  nunca os repositories (seção 8).


### Pagamento Pix — `POST /api/vendas/:id/pagamentos` (#44), webhook (#46, #47), rede de proteção e mensagens (#48) — implementados em 14/11/2026

Tudo no módulo `pagamentos` (`pagamento.service.ts` e `pagamento.repository.ts`). Duas regras valem para todo o fluxo:
o gateway (`gatewayPix`) **nunca** é chamado dentro de `comTransacao`, e quem decide se um pagamento existe, quanto
vale e em que status está é a **consulta** ao gateway, nunca o corpo do aviso.

**`POST /api/vendas/:id/pagamentos`** (cliente, dono) — `exigirOrigem`, `autenticar`, `limitePagamento` (20 pedidos
por IP em 10 minutos, contando todos → `429`). Nenhum campo do body é lido. Três etapas:

1. **Transação curta, sem rede:** trava o cliente (`travarParaAlteracao`, primeiro, como no `POST /api/vendas`) e a
   venda (`FOR UPDATE`, por `id` **e** `cliente_id`). Se já existe um pagamento `pendente` da venda, reaproveita
   (o mesmo `pagamentoId`); senão, cria um (`gateway 'abacatepay'`, `metodo 'pix'`, `valor` = `vendas.total`,
   `status 'pendente'`, sem cobrança). Depois de um `recusado` ou `cancelado`, nasce um novo. Dois pedidos ao mesmo
   tempo passam um de cada vez pela trava da venda: um pagamento só.
2. **Fora da transação:** `gatewayPix.criarCobrancaPix({ pagamentoId, vendaId, valor, expiraEm: vendas.expira_em })`.
   A AbacatePay é idempotente pelo `externalId 'pagamento-<id>'`: o mesmo `pagamentoId` devolve a **mesma** cobrança e
   o mesmo código. Falhou → `502`, o pagamento fica pendente sem cobrança, e o próximo pedido reaproveita o mesmo id.
3. **Grava a cobrança** só se o pagamento ainda não tem uma (ou já tem esta). Já tinha **outra** → `502` e log, sem
   sobrescrever. Se a cobrança reaproveitada já não está aberta no gateway, a consulta atualiza o banco e a resposta é
   `409` (paga) ou `502` (expirada/cancelada: o pagamento vira `cancelado` e o próximo pedido cria outro).

`201` com `Cache-Control: no-store`:

```json
{ "pagamentoId": 7, "codigoPix": "00020126...", "qrCodeImagem": "data:image/png;base64,...", "expiraEm": "2026-11-14T15:30:00.000Z" }
```

O código Pix e a imagem **não são gravados** no banco (pedir de novo com o mesmo pagamento devolve os mesmos). O Pix
vence junto com a venda (`expiraEm` = `vendas.expira_em`).

| Status | Quando | `erro` |
|---|---|---|
| `201` | Pix gerado (ou o mesmo de antes) | — |
| `400` | `:id` que não é inteiro positivo | `'Id inválido.'` |
| `401` | Sem login, ou conta desativada/anonimizada | `'Faça login para continuar.'` |
| `403` | Sem `Origin` | `'Origem da requisição não permitida.'` |
| `404` | Compra inexistente **ou de outro cliente** | `'Compra não encontrada.'` |
| `409` | Compra que não está `aguardando_pagamento`, ou que vence em menos de 60 s (ou já venceu) | `'Esta compra não pode mais ser paga.'` |
| `422` | Total abaixo de R$ 1,00 (mínimo do Pix) | `'O valor mínimo para pagar com Pix é R$ 1,00.'` |
| `429` | 21º pedido do IP em 10 minutos | `'Muitas tentativas. Tente de novo em alguns minutos. '` |
| `502` | Gateway indisponível, ou cobrança diferente da gravada | `'Não foi possível falar com o pagamento agora. Tente de novo em instantes.'` |

**Webhook (#46, #47)** — depois da validação (segredo e assinatura, `401` se inválidos), só `transparent.completed` e
`transparent.refunded` são processados; os outros eventos são confirmados com `200`. Do corpo, só são lidos o `id` do
aviso (`log_...`) e `data.transparent.id` (`pix_char_...`). Faltou um, ou fora do formato → `200` e ignora (log curto,
sem os ids).

1. **Idempotência (#46):** `INSERT INTO eventos_webhook ... ON CONFLICT DO NOTHING` com `payload` = **só**
   `{ cobrancaId }` (o corpo traz nome, e-mail e CPF mascarado do pagador: nada disso é gravado). Já existia e foi
   processado → `200` e para; já existia sem `processado_em` (falhou antes) → reprocessa.
2. **`processarCobranca(cobrancaId)` (#47)**, a mesma função da rede de proteção:
   - consulta a cobrança no gateway, **fora** de transação (falhou → `500`, a AbacatePay reenvia);
   - acha o pagamento pelo `gateway_cobranca_id`. Não achou: aceita só o caso da etapa 3 do `POST` que não chegou a
     gravar (o metadata da **consulta** aponta um pagamento sem cobrança, da mesma venda e do mesmo valor). Senão,
     `[pagamento] cobrança desconhecida` no log e o evento fica processado (para não ser reenviado para sempre);
   - numa transação, trava a **venda** e depois o **pagamento** (`FOR UPDATE`, sempre nesta ordem; ver a D-21) e aplica:

| Consulta | O que acontece |
|---|---|
| `aprovado` ou `estornado`, valor ≠ `pagamentos.valor` | Não confirma: log e `status_detalhe 'valor divergente'`, preservando a marca `pagamento indevido`/`estorno manual` quando existente |
| `aprovado`, pagamento já aprovado | Nada (idempotente) |
| `aprovado`, venda `aguardando_pagamento` (mesmo vencida, se a tarefa ainda não cancelou) | Pagamento `aprovado` (`gateway_pagamento_id` = id da cobrança); venda → `paga` (histórico com origem `gateway`). O estoque não muda |
| `aprovado`, venda cancelada ou já paga por outro pagamento | Pagamento `aprovado` + `estorno_solicitado_em`: vira **devolução** (abaixo). A venda nunca é reaberta |
| `estornado`, valor e cobrança conferidos | Pagamento `estornado`. Antes de envio/entrega, conclui cancelamento, histórico e devolução de estoque na mesma transação, inclusive estorno externo sem solicitação local; também recupera estado local já `estornado`. Depois de envio/entrega não repõe estoque automaticamente. Cobrança indevida/estorno manual não conclui automaticamente a venda |
| `cancelado` / `recusado` | O pagamento pendente vira esse status; a venda não muda |
| `em_disputa` | Pagamento `em_disputa` e expedição bloqueada. Consulta posterior aprovada pode resolver disputa ganha; estorno é terminal |
| `pendente` | Nada |

3. Sucesso → `processado_em = now()` e `200`. Falha nossa ou do gateway → `tentativas + 1`, `ultimo_erro` com um
   código curto (`P0001`, `GATEWAY_INDISPONIVEL`, ...) e `500` genérico.

**Devolução de pagamento indevido (#49, parte mínima)** — logo depois do COMMIT que pediu a devolução, uma tentativa:
Reconsulta autenticada primeiro: se já estornada, aplica somente a conclusão local; se aprovada, chama
`gatewayPix.estornar(cobrança, 'Pagamento recebido para compra já cancelada ou paga.')`. Aprovado ou "já reembolsada"
→ pagamento `estornado`; senão `estorno_tentativas + 1` e `estorno_ultimo_erro` com o código curto (ex.:
`INSUFFICIENT_FUNDS`). A tarefa de 5 em 5 minutos tenta de novo (até 50 por rodada). Com **5** tentativas, para e
registra `[estorno] pagamento <id> precisa de ação do admin`; a tela do admin entra no Lote 12.

**Rede de proteção (reconsulta)** — se um aviso da AbacatePay se perder, o pagamento é confirmado mesmo assim:
na **expiração** (antes de cancelar cada venda vencida com Pix pendente) e no **detalhe da compra** (no máximo 1
consulta a cada 20 s por pagamento). Detalhes nas duas seções acima.

**Mensagens do pagamento (#48, item 9 do PDF)** — campo `mensagem` do `pagamento` no detalhe da compra:

| `pagamento.status` | Status da venda | `mensagem` |
|---|---|---|
| `pendente` | — | `'Aguardando o pagamento do Pix.'` |
| `aprovado` | qualquer, menos os dois abaixo | `'Pagamento confirmado.'` |
| `aprovado` | `cancelada` ou `cancelamento_solicitado` (só aparece um aprovado com devolução pedida) | `'Pagamento recebido. A devolução está em andamento.'` |
| `cancelado` | `aguardando_pagamento` | `'O código Pix expirou. Gere um novo código para pagar.'` |
| `cancelado` | as outras | `'Pagamento não concluído.'` |
| `recusado` | — | `'O pagamento não foi aprovado. Gere um novo código Pix.'` |
| `estornado` | — | `'Pagamento devolvido.'` |
| `em_disputa` | — | `'Pagamento em análise.'` |

**Logs:** só ids nossos (pagamento, venda, evento) e códigos curtos. Nunca o id da cobrança, o código Pix, o token,
o segredo nem dado do pagador.


### Cancelamento (#35), admin de vendas (#39, #40, #41) e e-mails de status — implementados em 14/11/2026 (Lote 12)

**`POST /api/vendas/:id/cancelar`** — `exigirOrigem`, `autenticar`; **acima** da guarda de admin do `vendaRoutes`.
O cliente só cancela a própria venda (outra ou inexistente → `404 'Compra não encontrada.'`); o admin, qualquer uma
(`404 'Venda não encontrada.'`). Body opcional `{ motivo }` (texto até 300 caracteres depois do `trim`; vai para a
observação do histórico; as outras chaves são ignoradas). O que acontece depende do status **atual**, lido com a venda
travada (`FOR UPDATE`), e toda mudança passa antes pelo `podeTransicionar`:

| Status atual | O que acontece |
|---|---|
| `aguardando_pagamento` | Numa transação: `cancelada` (ator cliente ou admin), `estornarVenda` (o estoque volta) e o Pix `pendente` vira `cancelado` (o gateway não é chamado: o Pix vence sozinho; se for pago mesmo assim, o webhook devolve) |
| `paga`, `em_separacao`, `pronta_retirada` | Em **três passos**: (1) numa transação, trava o pagamento que confirmou a venda (`aprovado` sem `estorno_solicitado_em`), a venda vai para `cancelamento_solicitado` e o pagamento ganha `estorno_solicitado_em`; (2) **fora** da transação, uma tentativa de estorno no gateway; (3) a resposta mostra o estado final: estorno aprovado → a venda já está `cancelada` (o passo 2 conclui); falhou → continua `cancelamento_solicitado` e a tarefa de 5 em 5 minutos tenta de novo. Sem pagamento aprovado → `409 'Não foi possível cancelar agora. Fale com a loja.'` |
| `cancelamento_solicitado` | Cliente → `409 'O cancelamento desta compra já está em andamento.'`. Admin → só com as **5** tentativas automáticas esgotadas (senão `409 'O estorno ainda está sendo tentado automaticamente.'`) e com o motivo (senão `422 { motivo: 'Descreva como o estorno foi feito.' }`): o backend exige consulta autenticada com estorno integral confirmado (cobrança e valor conferidos; caso contrário `409`, indisponibilidade `502`); numa transação, o pagamento vira `estornado` (`status_detalhe 'estorno manual'`), a venda `cancelada` (ator admin, observação = motivo) e o estoque volta |
| `enviada`, `entregue`, `cancelada` | `409 'Esta compra não pode mais ser cancelada.'` |

Resposta `200` (`Cache-Control: no-store`): para o cliente, o mesmo formato do `GET /api/clientes/me/vendas/:id`;
para o admin, o do `GET /api/vendas/:id`. Com o estorno pendente, `pagamento.mensagem` é `'Cancelamento registrado.
A devolução do pagamento está em andamento.'`. Outros erros: `401` sem login, `403` sem `Origin`, `422` motivo que
não é texto ou com mais de 300 caracteres.

**Conclusão automática (correção de 15/11/2026):** resposta do estorno e reconsulta/webhook convergem no mesmo helper.
Na mesma `comTransacao`, trava venda → pagamento, relê estado/venda/cobrança após a espera, grava o estado financeiro
e, somente com cancelamento solicitado e pagamento pertinente, conclui `cancelada` (ator `sistema`, observação
`'Pagamento devolvido.'`), histórico e `estornarVenda(vendaId, client)`. Erro de banco desfaz todos esses efeitos locais.
Preserva a exceção antiga de venda sem baixa: registra a inconsistência e cancela sem inventar crédito de estoque.
Chamadas ao gateway ficam fora dos locks; notificações, depois do COMMIT.

Antes de um novo pedido financeiro, `tentarEstornoPendente` reconsulta: confirmação de estorno já executado só conclui
localmente; consulta pendente/recusada/divergente não autoriza novo estorno. O job recupera pagamentos já `estornado`
com conclusão local pendente, mesmo com 5 tentativas. O limite continua valendo para novos pedidos financeiros.
Retries simultâneos são agrupados por pagamento **neste processo**; não há lease distribuído. Em múltiplas instâncias,
uma janela entre reconsulta e chamada externa permanece: a proteção financeira depende da recusa do segundo estorno
pelo adaptador/gateway, sem prometer ausência de chamadas redundantes. Locks/estado/ledger impedem efeito local duplo.

O pagamento **indevido** (em dobro, ou de venda já cancelada; `status_detalhe 'pagamento indevido'`) só muda o próprio
status. `estorno manual` também é excluído da conclusão automática, pois a conclusão manual de cobrança indevida
substituía esse detalhe; a conclusão manual da compra já cancela tudo atomicamente. Divergência de valor não apaga
essas marcas. Dados legados com vínculos/classificação perdidos exigem reconciliação individual; não inferir o
pagamento correto pelo último evento. Procedimento e limites no [relatório](docs/estorno-confirmacao-2026-11-15.md).

**`POST /api/pagamentos/:id/concluir-estorno`** (admin; `exigirOrigem`, `autenticar`, `exigirAdmin`) — a conclusão
manual de um pagamento indevido cujo estorno falhou 5 vezes. Body `{ motivo }` obrigatório (até 300) → senão `422`.
Só se o pagamento está `aprovado`, com `estorno_solicitado_em` e 5 tentativas (senão `409 'Este pagamento não está
esperando uma devolução manual.'`); o pagamento da compra de uma venda em `cancelamento_solicitado` → `409 'Este é o
pagamento da compra: conclua pelo cancelamento da venda.'`. Inexistente → `404 'Pagamento não encontrado.'`. `200`
`{ id, vendaId, status: 'estornado', statusDetalhe: 'estorno manual' }`; o motivo fica em `estorno_ultimo_erro` (o
pagamento em dobro não tem histórico de venda). A venda não muda. Antes da transação, o backend consulta a cobrança e exige estado estornado e valor integral; uma declaração do admin sem essa confirmação retorna `409`.

**Rotas de admin** — abaixo da guarda única `vendaRoutes.use(autenticar, exigirAdmin)` (D-41): sem login `401`,
cliente `403`, também em caminho desconhecido. Todas com `Cache-Control: no-store`.

- **`GET /api/vendas`** (#39) — paginada (seção 4). Query, conferida antes do banco (inválido → `400 'Parâmetros
  inválidos'`, com todos os erros juntos; repetido é inválido; outros parâmetros são ignorados):

| Query | Regra |
|---|---|
| `clienteId` | inteiro de 1 a 2147483647 |
| `status` | um dos valores do DOMAIN `status_venda` |
| `tipoEntrega` | `correios`, `propria` ou `retirada` |
| `de`, `ate` | `AAAA-MM-DD`, uma data que existe, `de <= ate`; dias inteiros no fuso da loja (`America/Sao_Paulo`), sobre `criado_em` |
| `problemaPagamento` | `true` ou `false`; `true` = vendas com algum pagamento `aprovado` com o estorno pedido e 5 tentativas, ou `em_disputa`, ou `status_detalhe 'valor divergente'` |
| `pagina`, `limite` | seção 4 |

  Ordem: mais recentes primeiro; com `status=paga`, as **mais antigas** primeiro (a fila de separação). Cada item:
  `{ id, status, tipoEntrega, total, clienteNome, quantidadeItens, criadoEm }`. Uma consulta por página (sem N+1) e
  uma de contagem com o mesmo `WHERE`.
- **`GET /api/vendas/:id`** (#40) — o detalhe do cliente (itens, entrega, `codigoRastreio`, `historico`, `pagamento`
  com a mensagem) mais `cliente: { id, nome, email, telefone }` e `pagamentos`: todos, do mais antigo ao mais novo,
  `{ id, status, metodo, valor, cobrancaInicio, estornoSolicitadoEm, estornoTentativas, estornoUltimoErro,
  statusDetalhe, criadoEm }`. `cobrancaInicio` = o começo do id da cobrança (`pix_char_` + 6 caracteres + `…`), para o
  admin achar no painel da AbacatePay: o id inteiro **nunca** sai. Sem reconsulta no gateway. `404 'Venda não
  encontrada.'`.
- **`GET /api/vendas/:id/historico`** (#40) — `[{ statusAnterior, status, origem, alteradoPor: { id, nome } | null,
  observacao, data }]`, em ordem cronológica. `404 'Venda não encontrada.'`.
- **`POST /api/vendas/:id/status`** (#41, `exigirOrigem`) — body `{ status, observacao?, codigoRastreio? }`, com a venda
  travada e o `mudarStatus` (ator admin, observação até 300). Responde o detalhe de admin.

| Situação | Status | Resposta |
|---|---|---|
| `status` fora de `em_separacao`, `enviada`, `pronta_retirada`, `entregue` (inclusive `paga` e `cancelada`) | `422` | `{ status: 'Escolha em_separacao, enviada, pronta_retirada ou entregue.' }` |
| `observacao` que não é texto ou com mais de 300 | `422` | `{ observacao: ... }` |
| `codigoRastreio` fora do formato dos Correios (`/^[A-Z]{2}\d{9}[A-Z]{2}$/` depois do `trim` e das maiúsculas) | `422` | `{ codigoRastreio: 'Informe o código de rastreio dos Correios no formato AA123456789BR.' }` |
| Venda inexistente | `404` | `'Venda não encontrada.'` |
| Transição que a tabela não permite ao admin (ex.: pular etapas) | `409` | `'Não é possível mudar de <atual> para <novo>.'` |
| `enviada` numa venda de retirada / `pronta_retirada` numa venda com entrega | `409` | `'Uma compra para retirada na loja não é enviada.'` / `'Só compras para retirada na loja ficam prontas para retirada.'` |
| `enviada` pelos Correios sem rastreio | `422` | `{ codigoRastreio: 'Informe o código de rastreio dos Correios.' }` |
| Rastreio em `propria` ou `retirada` / em outro status que não `enviada` | `422` | `{ codigoRastreio: ... }` (os CHECKs do `20_vendas.sql`) |

  O rastreio é gravado antes do `mudarStatus`, na mesma transação (o CHECK de rastreio obrigatório é conferido a cada
  comando).

**E-mails de mudança de status (item 1 do PDF)** — `modulos/vendas/vendaNotificacoes.ts`, uma função só
(`notificarMudancaStatus`), chamada **depois do COMMIT** e sem esperar (falha → log curto, sem dados):

| A venda virou | Quem chama | Assunto |
|---|---|---|
| `paga` | webhook, reconsulta (expiração e detalhe) | `'Pagamento confirmado — pedido #<id>'` |
| `enviada` | #41 (com o código de rastreio, quando há) | `'Seu pedido #<id> foi enviado'` |
| `pronta_retirada` | #41 (com o endereço da loja, `enderecoLoja` do `frete.config.ts`) | `'Seu pedido está pronto para retirada — pedido #<id>'` |
| `entregue` | #41 | `'Pedido entregue — pedido #<id>'` |
| `cancelada` | #35 e a conclusão do estorno (`'O valor foi devolvido.'` quando havia pagamento) | `'Compra cancelada — pedido #<id>'` |

A expiração **não** manda e-mail. Conta anonimizada (sem e-mail) não recebe. Texto simples, sem link, sem código Pix e
sem dado do gateway. O envio passa por `canalEmail.enviar` (o "seam" dos testes, como o `gatewayPix`); em
desenvolvimento sem `EMAIL_API_KEY`, o `utils/email.ts` imprime o e-mail no terminal. Em produção o envio é pelo
Resend (D-54): só texto, timeout de 10 s, e uma falha do provedor nunca desfaz a mudança de status nem muda a resposta.

---

## 7. Banco de dados

### Nomes
| Item | Padrão | Exemplo |
|---|---|---|
| Tabela | plural, `snake_case` | `clientes`, `itens_venda`, `movimentacoes_estoque` |
| Coluna | `snake_case` | `nome_cientifico`, `preco_unitario` |
| PK | `id SERIAL` (tabela de detalhe 1:1 usa `produto_id`) | |
| FK | `<entidade no singular>_id` | `cliente_id`, `venda_id` |
| Índice | `idx_<tabela>_<coluna(s)>` | `idx_vendas_cliente` |
| Dinheiro | `INTEGER` em centavos + `CHECK (>= 0)` | `preco`, `total`, `preco_unitario` |
| Datas | `criado_em` / `atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()` | |
| Enum | `TEXT` + `CHECK (col IN (...))`, valores minúsculos `snake_case` | `status IN ('aberta', 'paga', 'cancelada')` |
| Enum usado em mais de uma coluna | `CREATE DOMAIN <nome> AS TEXT CHECK (VALUE IN (...))` — a lista fica num lugar só | `status_venda` (vendas e histórico) |
| Soft delete | `ativo BOOLEAN NOT NULL DEFAULT TRUE` | |

### Arquivos SQL — um por domínio, para não editarmos o mesmo arquivo

O Postgres executa `db/init/*.sql` em ordem alfabética, então a numeração define a ordem das FKs:

| Arquivo | Dono | Conteúdo |
|---|---|---|
| `01_schema.sql` *(já existe — renomear para `01_catalogo.sql`)* | Dev 2 | categorias, produtos, tabelas de detalhe |
| `10_clientes.sql` | Celio | clientes, enderecos_cliente, sessoes, tokens_recuperacao_senha |
| `20_vendas.sql` | Celio | domain status_venda, vendas, itens_venda, historico_status_venda, pagamentos, eventos_webhook |
| `21_vendas_idempotencia.sql` | Celio | `vendas.chave_idempotencia` e `vendas.hash_requisicao` (Idempotency-Key do `POST /api/vendas`); em banco existente, aplicar com o comando do topo do arquivo, sem `db:reset` |
| `22_pagamentos_estorno.sql` | Celio | `pagamentos.estorno_solicitado_em`, `gateway_cobranca_id` anulável e único, `gateway_pagamento_id` VARCHAR(100), um pendente por venda e o índice dos estornos pendentes (Lote 11); em banco existente, aplicar com o comando do topo do arquivo, sem `db:reset` |
| `30_estoque.sql` | Dev 2 | movimentacoes_estoque (pode ter FK para vendas) |
| `31_estoque_vendas.sql` | Backend 1 | evolução002 de operações/movimentos vinculados a vendas; sem alterar schema comercial |
| `90_seed.sql` | ambos (só `INSERT`) | dados de exemplo |

Os scripts de init só rodam com o volume vazio: depois de mudar um `.sql`, rode `npm run db:reset`.

### Queries
- Só a camada `repository` importa `db` de `config/db.ts`.
- **Sempre** parâmetros (`$1, $2`). Nunca concatenar valores do usuário na string SQL.
- Listar nunca usa `SELECT *` — liste as colunas com alias camelCase.
- Toda listagem filtra `WHERE ativo` por padrão.
- `UPDATE` sempre seta `atualizado_em = now()`.
- Operações que escrevem em mais de uma tabela usam transação com o helper compartilhado:

```ts
// utils/transacao.ts (compartilhado)
import type { PoolClient } from 'pg'
import { db } from '../config/db.js'

export async function comTransacao<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const resultado = await fn(client)
    await client.query('COMMIT')
    return resultado
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
```

Funções de repository que podem rodar dentro de transação recebem o executor como **último** parâmetro opcional:
```ts
inserir(dados: NovaVenda, executor: Queryable = db) { ... }
```

---

## 8. Comunicação entre módulos (vendas ↔ catálogo/estoque)

Um módulo **nunca** importa o repository do outro nem faz SQL em tabela do outro. Usa apenas as funções públicas do **service**, com os contratos abaixo. Mudou a assinatura? Avise e atualize aqui.

**Regra de estoque:** só o módulo `estoque` escreve em `produtos.estoque`. Toda mudança gera uma linha em `movimentacoes_estoque`.

### Contratos que o Dev 2 expõe (Celio consome em vendas)

```ts
// modulos/catalogo/produto.service.ts
produtoService.buscarParaVenda(ids: number[], executor?: Queryable): Promise<ProdutoVenda[]>
// ProdutoVenda = { id: number; nome: string; preco: number; ativo: boolean; categoria: string }
// preco = mesmo inteiro em centavos de ProdutoPublico.preco; categoria = categorias.slug
//   (vendas precisa saber quais itens são 'peixes' para a regra de entrega)
//   (decidido em 19/10/2026 — implementado em 05/11/2026, D-51)
// Com executor (client de comTransacao): FOR NO KEY UPDATE OF p em ordem de id, a mesma da baixarParaVenda,
//   até o COMMIT; sem executor (cotação de frete): consulta simples no pool, sem trava.
// Retorna só os encontrados, inclusive inativos (ativo: false), sem repetidos e ordenados por id;
// quem chama decide o erro para id faltando ou inativo. Lista vazia → [] sem ir ao banco.
// ID que não seja inteiro de 1 a 2147483647, ou mais de 100 IDs depois de tirar os repetidos → Error comum (500):
//   vendas valida o body e responde 422 antes.

// modulos/estoque/estoque.service.ts
estoqueService.baixarParaVenda(vendaId: number, itens: ItemMovimento[], client: PoolClient): Promise<void>
estoqueService.estornarVenda(vendaId: number, client: PoolClient): Promise<void>
// ItemMovimento = { produtoId: number; quantidade: number }
// Implementados em 04/11/2026. PoolClient obrigatório, já dentro de comTransacao.
// baixarParaVenda lança ItensIndisponiveisError extends AppError (409 'Estoque insuficiente'):
//   itensIndisponiveis: [{produtoId, quantidade}] (quantidades solicitadas)
//   detalhes { "itens.<produtoId>.quantidade": "Produto ID indisponível para a quantidade solicitada: Q." }
// Não devolve contagem exata de saldo nem nome de produto inativo.
// Esse 409 por itens.<produtoId>.quantidade + itensIndisponiveis foi aceito pelo grupo como contrato oficial
// em 05/11/2026 (D-51). Para responder pelo índice do body ("itens.0.quantidade", seção 5), vendas traduz
// cada produtoId de itensIndisponiveis para o(s) índice(s) do item no body.
```

`baixarParaVenda` faz `UPDATE produtos SET estoque = estoque - $1 WHERE id = $2 AND estoque >= $1`;
se nenhuma linha for afetada, lança o 409 acima. O `CHECK (estoque >= 0)` do banco é só rede de segurança.
(decidido em 19/10/2026 — implementado no Backend 1 em 04/11/2026)

### Estoque de venda — contrato interno implementado em 04/11/2026

`ItemMovimento` agora existe em `types/index.ts`. Os dois helpers retornam `Promise<void>`, usam somente o
PoolClient do chamador e **não** abrem transação, fazem COMMIT/ROLLBACK, chamam gateway ou alteram estado de venda.
Não há rota pública nova. Uma sondagem SAVEPOINT/RELEASE exige transação ativa; sem BEGIN o PostgreSQL
recusa `25P01` antes das escritas. B2 deve propagar qualquer falha até `comTransacao`, sem confirmar uma venda com erro.

- **Baixa:** primeira execução exige venda persistida em `aguardando_pagamento` e todos os itens já persistidos.
  IDs/quantidades numéricos positivos até INT32MAX; sem campos adicionais, soma repetidos, recusa overflow e
  ordena por ID. Confere igualdade com itens_venda, existência, ativo e saldo. Bloqueia venda, itens e produtos
  ordenados com FOR NO KEY UPDATE; mantém UPDATE condicional `ativo AND estoque >= quantidade`.
  Qualquer indisponível gera 409 com todos os IDs/quantidades solicitadas, sem baixa parcial após rollback.
  Retry da mesma venda e mesmas quantidades é no-op; intenção diferente409. Pagamento não chama baixa novamente.
- **Devolução:** B2 primeiro muda a venda para `cancelada` **na mesma transação**, após validar o evento.
  `estornarVenda` rejeita todos os demais estados, inclusive cancelamento_solicitado/enviada/entregue, e passagem
  histórica por envio/entrega. Lê somente as baixas originais imutáveis, nunca itens_venda; pode devolver para
  produto inativo, sem reativar. Ausência de baixa409; overflow409 sem créditos parciais. Repetição/concorrência é no-op.
- **Operações:** `origem=venda`, sem autoria admin/chave UUID de HTTP/hash; uma operação por `(venda_id,tipo_venda)`,
  com vários movimentos (um/produto). Estorno referencia operação/movimentos originais. Constraints verificam
  quantidades, unicidade e integralidade no COMMIT; operação confirmada não aceita movimentos posteriores.
  Histórico existente e API administrativa permanecem imutáveis. Nenhuma reserva/alocação separada foi criada.
- **B2 continua responsável:** autenticar/Origin/dono; preço e frete calculados no servidor, snapshots/totais,
  transições/histórico, idempotência da criação HTTP e do pagamento, relógio/expira_em de30min e job a cada5min.
  Cliente não paga cancela ou expira: cancelar+estornarVenda juntos. Paga: manter cancelamento_solicitado até
  estorno financeiro aprovado; depois cancelar+estornarVenda juntos. B1 não deduz aprovação por ler status financeiro
  ambíguo: a transição para cancelada é a pré-condição confiada ao orquestrador B2. Enviada/entregue não devolvem automaticamente.
- **Migração:** novo `31_estoque_vendas.sql`/versão002, aplicado após30/versão001 pelo mesmo comando
  `npm run db:migrar-estoque`, em transação única, sem reset/saldos retroativos. Não aplicar em banco compartilhado
  sem janela autorizada/backup/pausa de escritas. Código das consultas exige002 antes de habilitar a nova versão.

Exemplo para o **futuro service de B2**, ainda não conectado a rotas:

```ts
await comTransacao(async (client) => {
  const vendaId = await criarVendaEItensValidados(client) // implementação/dados de B2
  await estoqueService.baixarParaVenda(vendaId, itensValidados, client)
})
// Cancelamento/expiração autorizados, ou após confirmar o estorno financeiro fora dos locks:
await comTransacao(async (client) => {
  // B2 bloqueia/revalida venda, pagamento e transição; grava cancelada + histórico.
  await concluirCancelamentoValidado(vendaId, client)
  await estoqueService.estornarVenda(vendaId, client)
})
```

Esses nomes de orquestração são ilustrativos, não novas funções implementadas. A criação/vendas real ainda
não existe nesta base nem nos sete commits remotos examinados. Contrato, riscos e testes:
[estoque por venda](docs/estoque-vendas-2026-11-04.md). A proposta anterior de alocação do Ciclo3 é histórica;
esta tarefa adota D-16/D-21/D-26 sem reserva separada. O PDF (baixa no pagamento) continua divergente;
as decisões explícitas desta tarefa determinam baixa na criação.

```ts
// modulos/catalogo/servico.service.ts
servicoService.listarOpcoes(): Promise<string[]>   // valores aceitos no campo servico do orçamento
// (decidido em 19/10/2026 — implementação: Dev 2)
```

(para o módulo `orcamentos` não importar `data/servicos.ts` diretamente)

`ProdutoVenda` e `ItemMovimento` ficam em `types/index.ts` (compartilhado), porque os dois módulos usam.

### Fluxo de `POST /api/vendas` — implementado em 05/11/2026 (#30, #31)
Contrato da rota (body, resposta e erros) na seção 6. Os helpers de estoque não reprecificam itens nem confirmam
frete. Não confiar no preço salvo no navegador.

Fora da transação (barato, sem trava):

1. `vendaService.criar` valida o body (422) e soma os itens repetidos do mesmo produto (`venda.validacao.ts`).
2. Lê nome e telefone do cliente; sem telefone → 422.

Dentro de `comTransacao`, com as travas sempre nesta ordem:

3. `clienteRepository.travarParaAlteracao` (cliente `FOR UPDATE`, `AND ativo`); conta inativa/anonimizada → 401.
   Idempotência (Lote 9b): busca a venda do cliente com a `Idempotency-Key`. Mesmo hash → devolve essa venda
   (`vendaRepository.buscarCompleta`) sem criar nada; outro hash → 409. Um pedido repetido em paralelo espera nesta
   trava e, quando passa, já acha a venda pronta; o `UNIQUE (cliente_id, chave_idempotencia)` é a rede de segurança
   (um 23505 nele é tratado como repetição).
4. #31: conta as vendas `aguardando_pagamento` com `expira_em > now()`; 5 ou mais → 409.
5. Endereço buscado por id **e** `cliente_id` (outro cliente → 404); na retirada, nenhum.
6. `produtoService.buscarParaVenda(ids, client)` **com o client**: trava os produtos em ordem de id até o COMMIT e
   confere existência e `ativo` (faltando/inativo → 422 no índice). O `preco_unitario` vem **desta** leitura.
7. Subtotal com esses preços, `calcularFrete` (o índice do 422 do peixe é traduzido para o do body) e total.
   Total diferente do `totalEsperado` → 409, antes de qualquer INSERT.
8. Insere `vendas` (cópia do endereço nos `entrega_*`, D-12, e a chave + o hash do pedido), `itens_venda` (já somados, uma linha por produto) e o
   primeiro `historico_status_venda` (`origem 'cliente'`) **antes** da baixa → `estoqueService.baixarParaVenda`
   com os mesmos produtos e quantidades. O 409 'Estoque insuficiente' (por `produtoId`) é traduzido para o índice.
9. Qualquer erro desfaz tudo: nenhuma venda, item, histórico ou baixa fica. A resposta é montada do banco pela
   mesma `buscarCompleta` da repetição.

A venda lê o catálogo **uma vez só**, com o client (D-51). A checagem rápida sem trava é a cotação
(`POST /api/frete/calcular`, #28), que o carrinho chama antes da compra e de onde vem o `totalEsperado`.

### Gateway de pagamento — AbacatePay, Pix transparente (02/11/2026)
O gateway é a **AbacatePay, API v2** (D-19). Começa só com **Pix transparente** (D-18): o backend cria a cobrança
com o valor em centavos e recebe o código Pix e a imagem do QR code; o cliente paga no app do banco, sem página do
gateway e sem sair do site. A cobrança vai sem dados do cliente (D-31). Cartão fica para depois.

Todo o código do gateway fica isolado em `modulos/pagamentos/gateway.ts` (D-20), e o banco usa nomes genéricos
(`gateway_*`), para que a escolha afete só esse arquivo. Variáveis: `GATEWAY_ACCESS_TOKEN` e `GATEWAY_WEBHOOK_SECRET`.

**Implementado na #44 (Lote 11, 14/11/2026):** `POST /api/vendas/:id/pagamentos` responde
`{ pagamentoId, codigoPix, qrCodeImagem, expiraEm }`. `codigoPix` é o copia e cola; `qrCodeImagem` é um data URL
(`data:image/png;base64,...`) para usar direto num `<img>`; `expiraEm` em ISO 8601. Contrato completo na seção 6
("Pagamento Pix").

**`gatewayPix` (Lote 11):** o `gateway.ts` exporta também `gatewayPix = { criarCobrancaPix, consultarCobranca,
estornar }`. O `pagamento.service.ts` chama **sempre** `gatewayPix.xxx`, nunca o import direto: um import de ES module
não pode ser trocado depois de carregado, mas a propriedade de um objeto pode, e os testes de integração trocam as três
funções por falsas (nenhum teste fala com a AbacatePay de verdade).

**Exceção à regra desta seção (Lotes 11 e 12):** `pagamentos` e `vendas` são do mesmo dono, e o `pagamento.service.ts` usa
o `vendaRepository` (travar a venda e `mudarStatus` para `paga`), o `podeTransicionar` e o
`clienteRepository.travarParaAlteracao`, como o `venda.service.ts` já usa o `clienteRepository` e o
`enderecoRepository`. Usar o `vendaService` criaria um import circular (o `venda.service.ts` chama o
`pagamentoService` no detalhe da compra). No sentido contrário vale a regra: `vendas` só chama o `pagamentoService`
(os pagamentos do detalhe saíram do `venda.repository.ts` para o `pagamento.repository.ts`). No Lote 12, o
`pagamento.service.ts` passou a usar também o `estoqueService.estornarVenda` (conclusão do cancelamento) e o
`vendaNotificacoes.ts` (e-mail de pagamento confirmado e de cancelamento); o `venda.repository.ts` lê `clientes` (o
nome na listagem e no histórico do admin) e `pagamentos` (o filtro `problemaPagamento` e o "valor devolvido" do e-mail)
num JOIN/EXISTS da mesma consulta, para não fazer uma consulta por venda. Os três módulos são do mesmo dono.

**Webhook:** `POST /api/pagamentos/webhook?webhookSecret=<segredo>` (gateway). Sem `autenticar`, sem `exigirOrigem`
e sem rate limit, porque quem chama é a AbacatePay, que não manda Origin nem cookie. Valida o `webhookSecret` e a
assinatura `X-Webhook-Signature` sobre o corpo cru (D-21): inválido → `401` `{ erro: 'Não autorizado.' }`;
válido → `200` `{ recebido: true }`. Desde o Lote 11 (#46/#47) grava o evento e processa a cobrança pela reconsulta:
seção 6, "Pagamento Pix".

### Venda não paga, pagamento e cancelamento
- Uma tarefa agendada do módulo `vendas` cancela vendas `'aguardando_pagamento'` vencidas e chama
  `estoqueService.estornarVenda`.
- O webhook só confirma o pagamento (venda → `'paga'`); não mexe em estoque. Sempre valida a
  assinatura e reconsulta o pagamento na API do gateway antes de confirmar.
- Pagamento aprovado de venda já cancelada ou expirada, ou de venda já paga por outro pagamento (em dobro) → o
  pagamento fica `aprovado` com `estorno_solicitado_em` e é devolvido pelo gateway (uma tentativa logo depois do
  aviso e as outras pela tarefa, até 5; Lote 11). A venda nunca é reaberta e o estoque não muda.
- Cancelar venda paga: estorno **automático** do valor total pela API do gateway; depois `estornarVenda`.
  Se o gateway falhar, a venda fica `'cancelamento_solicitado'` e o estorno é tentado de novo. Implementado no Lote 12
  (seção 6, "Cancelamento").
- O estorno é tentado até 5 vezes pela tarefa agendada (contador em `pagamentos.estorno_tentativas`);
  depois disso a venda continua em `'cancelamento_solicitado'` e o admin resolve manualmente.
  A AbacatePay não tem chave de idempotência no estorno (D-22). Repetir é seguro mesmo assim: o segundo pedido é
  recusado com "Esta cobrança já foi reembolsada.", que conta como **sucesso** (já estornado). (Corrigido em
  03/11/2026; antes este item citava uma chave `estorno-venda-<id>` que o gateway não oferece.)
- O cliente pode cancelar até antes de a venda ser enviada.

---

## 9. Arquivos compartilhados

`app.ts`, `server.ts`, `config/*`, `middlewares/*`, `utils/*`, `types/index.ts`, `routes/index.ts`, `package.json`, `tsconfig.json`, `docker-compose.yml`, `.env.example`, este `api.md`.

Middlewares de acesso: `middlewares/autenticar.ts` e `middlewares/exigirAdmin.ts` (dono: Celio).
Envio de e-mail: `utils/email.ts` (dono: Celio) — serviço de envio de e-mail usado por mais de um módulo.

- Mudança neles = **PR separado e pequeno**, com aviso no grupo antes.
- Nova dependência no `package.json`: combinar antes (evita dois instalarem libs diferentes para a mesma coisa).
  Já combinadas: `argon2` (hash de senha), `express-rate-limit` (rate limit) e `helmet` (cabeçalhos de segurança,
  versão exata 8.3.0, Lote 13). O e-mail usa o Resend pela API HTTP com o `fetch` nativo, sem SDK (D-54).
- Nova variável de ambiente: adicionar em `config/env.ts` **e** em `.env.example` no mesmo PR.
  Novas: `API_URL`, `FRONTEND_URL`, `GATEWAY_ACCESS_TOKEN`, `GATEWAY_WEBHOOK_SECRET`,
  `EMAIL_API_KEY`, `EMAIL_REMETENTE` (obrigatórias em produção desde o Lote 14a, D-54); no Lote 13, `FRONTEND_DIST` e
  `PERMITIR_SIMULACAO_PIX` (opcionais, D-53).
  - `FRONTEND_URL` = endereço público do frontend, usado **só** para montar links em e-mails.
  - `FRONTEND_DIST` = a pasta do build do frontend; definida, o backend serve o site no mesmo endereço da API.
  - `PERMITIR_SIMULACAO_PIX` = `true` liga a simulação de Pix da demonstração (só com a chave de teste).
  - `CORS_ORIGIN` (já existe) = origem aceita no CORS e na checagem do header `Origin` (CSRF).
  - Quais são obrigatórias (sempre e só em produção) e quais têm padrão: D-52.

O `routes/index.ts` já deve ficar com todos os módulos montados, uma linha cada, para ninguém precisar editar depois:

```ts
routes.use('/', catalogoRoutes)              // Dev 2: /categorias, /produtos, /peixes, /servicos
routes.use('/estoque', estoqueRoutes)        // Dev 2
routes.use('/auth', authRoutes)              // Celio
routes.use('/clientes', clienteRoutes)       // Celio
routes.use('/vendas', vendaRoutes)           // Celio (inclui /vendas/:id/pagamentos)
routes.use('/frete', freteRoutes)            // Celio
routes.use('/pagamentos', pagamentoRoutes)   // Celio (webhook)
routes.use('/orcamentos', orcamentoRoutes)   // Celio
```

---

## 10. Estilo de código

Seguir o que já existe no projeto:

- TypeScript `strict`. Proibido `any` — use `unknown` e faça o narrowing.
- **Sem ponto e vírgula**, aspas **simples**, indentação de **2 espaços**, vírgula no final em listas multilinha, linhas até ~120 colunas.
- ES Modules com extensão **`.js`** nos imports relativos (exigência do `NodeNext`): `import { db } from '../../config/db.js'`.
- `import type` para importar só tipos.
- Ordem dos imports: pacotes externos → arquivos do projeto, cada grupo em ordem alfabética.
- Funções de service/repository são `async` e retornam tipos explícitos (`Promise<Cliente>`).
- Comentários em português, só quando o *porquê* não é óbvio.
- Nada de `console.log` esquecido em PR (o `console.error` do `errorHandler` é a exceção).
- Antes do PR: `npm run typecheck` sem erros.

### Exemplo completo de um módulo

```ts
// modulos/clientes/cliente.routes.ts
import { Router } from 'express'
import { clienteController } from './cliente.controller.js'

export const clienteRoutes = Router()

clienteRoutes.get('/', clienteController.listar)
clienteRoutes.get('/:id', clienteController.buscarPorId)
clienteRoutes.post('/', clienteController.criar)
clienteRoutes.patch('/:id', clienteController.atualizar)
clienteRoutes.delete('/:id', clienteController.remover)
```

```ts
// modulos/clientes/cliente.controller.ts
import type { Request, Response } from 'express'
import { idParam, paginacao } from '../../utils/validacao.js'
import { clienteService } from './cliente.service.js'

export const clienteController = {
  async listar(req: Request, res: Response) {
    res.json(await clienteService.listar({ busca: req.query.busca as string | undefined, ...paginacao(req.query) }))
  },

  async buscarPorId(req: Request<{ id: string }>, res: Response) {
    res.json(await clienteService.buscarPorId(idParam(req.params.id)))
  },

  async criar(req: Request, res: Response) {
    res.status(201).json(await clienteService.criar(req.body ?? {}))
  },

  async atualizar(req: Request<{ id: string }>, res: Response) {
    res.json(await clienteService.atualizar(idParam(req.params.id), req.body ?? {}))
  },

  async remover(req: Request<{ id: string }>, res: Response) {
    await clienteService.remover(idParam(req.params.id))
    res.status(204).end()
  },
}
```

```ts
// modulos/clientes/cliente.service.ts
import { AppError } from '../../utils/AppError.js'
import { clienteRepository } from './cliente.repository.js'
import type { Cliente, NovoCliente } from './cliente.types.js'

function validar(dados: Partial<NovoCliente>): NovoCliente {
  const erros: Record<string, string> = {}
  const nome = String(dados.nome ?? '').trim()
  if (nome.length < 2) erros.nome = 'Digite o nome (pelo menos 2 letras).'
  if (Object.keys(erros).length) throw new AppError('Dados inválidos', 422, erros)
  return { nome, email: dados.email?.trim().toLowerCase() || null }
}

export const clienteService = {
  async buscarPorId(id: number): Promise<Cliente> {
    const cliente = await clienteRepository.buscarPorId(id)
    if (!cliente) throw new AppError('Cliente não encontrado', 404)
    return cliente
  },

  async criar(dados: Partial<NovoCliente>): Promise<Cliente> {
    return clienteRepository.inserir(validar(dados))
  },
  // ...
}
```

```ts
// modulos/clientes/cliente.repository.ts
import { db } from '../../config/db.js'
import type { Cliente, NovoCliente } from './cliente.types.js'

const colunas = `id, nome, email, criado_em AS "criadoEm", atualizado_em AS "atualizadoEm"`

export const clienteRepository = {
  async buscarPorId(id: number): Promise<Cliente | null> {
    const { rows } = await db.query<Cliente>(`SELECT ${colunas} FROM clientes WHERE id = $1 AND ativo`, [id])
    return rows[0] ?? null
  },

  async inserir({ nome, email }: NovoCliente): Promise<Cliente> {
    const { rows } = await db.query<Cliente>(
      `INSERT INTO clientes (nome, email) VALUES ($1, $2) RETURNING ${colunas}`,
      [nome, email],
    )
    return rows[0]
  },
  // ...
}
```

---

## 11. Autenticação e acesso

### Homologação conjunta — Ciclo 0 (31/10/2026)

A versão combinada contém as guardas Origin de auth/orçamentos, login/logout/sessão, troca de senha e
rate limit do Backend 2, junto do catálogo, parser protegido e desativação do Backend 1. Não confundir o
mapa de rotas propostas com handlers existentes. Relatório: [`docs/ciclo-0-2026-10-31.md`](docs/ciclo-0-2026-10-31.md).

Login permite cinco falhas por minuto/IP; sucesso não consome o limite. Cadastro permite cinco tentativas
por hora/IP. A sexta recebe `429` com `Retry-After`; origem inválida e erros do parser não consomem esses
limites, pois são recusados antes. Os testes de integração verificam também os efeitos persistidos no banco.

**Proxy:** o código atual usa `trust proxy=1` somente em produção. Isso pressupõe exatamente um proxy
confiável, que sobrescreva X-Forwarded-For, e bloqueio de acesso direto ao backend. O teste de produção
comprova que um cliente com acesso direto consegue trocar o bucket de rate limit forjando esse header.
Topologia com mais saltos, TLS, firewall e configuração do ambiente publicado exigem confirmação da equipe;
não foram alterados por suposição. Em desenvolvimento, o header forjado não muda a chave do limitador.

O frontend tem proxy Vite para `/api`, mas seus services ainda usam mocks. Foi testado o protocolo HTTP
com Origin/CORS/cookie, não um fluxo de navegador consumindo uma integração frontend ainda inexistente.

- **Sessão:** login cria uma linha em `sessoes` (o banco guarda só o hash do token) e envia o cookie
  `sid` com `httpOnly`, `secure` em produção e `sameSite=lax`. Sem token em header, sem `localStorage`.
  Logout, troca de senha e cliente desativado apagam as sessões na hora.
- **Frontend:** toda chamada usa `fetch(url, { credentials: 'include' })`. CORS liberado só para
  `CORS_ORIGIN`, com `credentials: true`; nunca `origin: '*'`.

### Níveis de acesso

| Nível | Middlewares na rota |
|---|---|
| público | nenhum |
| logado / cliente | `autenticar` |
| admin | `autenticar, exigirAdmin` |
| gateway | validação de assinatura, sem `autenticar` |

```ts
clienteRoutes.get('/me', autenticar, clienteController.buscarMeusDados)         // cliente
clienteRoutes.get('/', autenticar, exigirAdmin, clienteController.listar)        // admin
```

- `autenticar` preenche `req.usuario: { id: number, papel: 'cliente' | 'admin' }` (tipo em `types/index.ts`).
- Admin só é criado por script (`npm run criar-admin`), nunca por rota.

### Recuperação de senha
- `POST /api/auth/esqueci-senha` recebe `{ email }`. Se o e-mail pertencer a uma conta ativa, **apaga todos os
  tokens anteriores do cliente**, gera um token aleatório, salva só o hash (SHA-256) em `tokens_recuperacao_senha`,
  com `expira_em` = agora + 30 minutos, e envia um e-mail com o link `<FRONTEND_URL>/redefinir-senha?token=<token>`.
  A resposta é **sempre** `202` com a mesma mensagem, exista o e-mail ou não, para não revelar quem tem conta.
- `POST /api/auth/redefinir-senha` recebe `{ token, novaSenha }`. O token é válido se existe e não venceu, e a conta
  precisa estar ativa e não anonimizada; senão `400` com mensagem genérica (`'Link inválido ou expirado.'`).
  A nova senha segue a regra de senha do cadastro (seção 6). Em uma transação: grava o novo `senha_hash`, apaga
  **todos** os tokens de recuperação do cliente e apaga **todas** as sessões dele.
- Não há limpeza periódica de tokens vencidos na entrega de 19/11: eles ficam até o cliente pedir outro link,
  redefinir a senha ou ser anonimizado.
- Rate limit nas duas rotas (por IP e, no `esqueci-senha`, também por e-mail).
- O token nunca é logado nem devolvido em resposta; ele só existe no link do e-mail.
- Implementado em 03/11/2026 (#19b, #19c): status e mensagens na seção 6, regras completas na D-09.

### Regras
- O dono vem do login: rotas `/me` usam `req.usuario.id`; nunca aceitar `clienteId` do body ou da URL
  em rota de cliente. Rotas de cliente com id de venda ou endereço filtram também por
  `cliente_id = req.usuario.id`; não achou → `404`.
- Em rotas de **cliente**, campos controlados pelo sistema são ignorados se vierem no body: `papel`, `ativo`,
  `status`, `preco`, `precoUnitario`, `subtotal`, `frete`, `total`, `clienteId`. Rotas de **admin** aceitam só
  os campos que cada uma documenta (ex.: `POST /api/vendas/:id/status` aceita `status`;
  `PATCH /api/clientes/:id` aceita `ativo`).
- `DELETE /api/clientes/me` (e `DELETE /api/clientes/:id`, do admin) anonimiza o cliente e apaga, na mesma
  transação, os endereços, as sessões e os tokens de recuperação de senha dele.
- Preço e total são sempre calculados a partir de `produtos.preco`.
- Nunca devolver `senha_hash` nem dados de pagamento; nunca logar senha, cookie ou token.
- `POST`/`PATCH`/`DELETE` (exceto o webhook) exigem header `Origin` igual a `CORS_ORIGIN` (proteção CSRF), e o
  `exigirOrigem` é o **primeiro** middleware. Nas escritas de admin de `/api/clientes`, `/api/vendas` e `/api/orcamentos`, ele roda numa
  guarda de escrita (`origemNasEscritas`) **antes** da guarda D-41, então um pedido de outro site é recusado sem
  consultar a sessão (Lote 14a, R-06). O mesmo vale para `/api/orcamentos`. Exceção: `POST /api/pagamentos/:id/simular`
  (a trava da demonstração vem antes, de propósito).
- O frontend faz proxy de `/api` para o backend, então o navegador enxerga uma única origem e o cookie
  `sameSite=lax` funciona sem domínio próprio. Em produção (D-53), o próprio backend serve o site: frontend e API
  no MESMO endereço (`https://DOMINIO` e `https://DOMINIO/api`).

### Produção: site e API no mesmo endereço, cabeçalhos e simulação de Pix (Lote 13, 14/11/2026)

- **Mesmo endereço (D-53):** com `FRONTEND_DIST`, o `app.ts` serve o build do frontend. Os arquivos de `/assets/` (com o
  hash do conteúdo no nome) saem com cache de 1 ano; o resto e o `index.html`, com `no-cache`. Todo `GET`/`HEAD` fora de
  `/api` que não é um arquivo recebe o `index.html` (o roteamento do React). `/api` e `/api/...` desconhecidos continuam
  `404` em JSON, nunca o HTML; `/assets/` que não existe também é `404`. O `express.static` recusa `../` e não serve
  dotfiles. Sem `FRONTEND_DIST`, nada muda (o Vite com o proxy de `/api`). Pasta sem `index.html` → o servidor não sobe.
- **Cabeçalhos (helmet, em toda resposta):** CSP `default-src 'self'`; `img-src 'self' data: https:`; `script-src
  'self'` mais o hash SHA-256 de cada script inline do `index.html` do build (o tema claro/escuro), calculado na subida;
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`; `font-src 'self' data: https://fonts.gstatic.com`;
  `connect-src 'self'`; `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`. Sem
  `'unsafe-eval'` e sem `'unsafe-inline'` em scripts. HSTS só em produção (`max-age=15552000`, sem preload e sem
  subdomínios); `Referrer-Policy: strict-origin-when-cross-origin`; `X-Content-Type-Options: nosniff`; o resto, o
  padrão do helmet.
- **Produção atrás do Caddy:** `trust proxy` = 1 (um salto). A app não publica porta; só o Caddy (80/443). Roteiro:
  [`docs/deploy.md`](docs/deploy.md).
- **`POST /api/pagamentos/:id/simular`** (admin, `exigirOrigem`, `autenticar`, `exigirAdmin`): só existe com
  `PERMITIR_SIMULACAO_PIX=true` **e** a chave de teste da AbacatePay (`abc_dev_...`). Faltou uma das duas → `404` igual
  ao de uma rota inexistente, sem conferir login. O pagamento precisa estar `pendente` e com cobrança (senão `409 'Só
  um Pix pendente, já gerado, pode ter o pagamento simulado.'`; inexistente → `404 'Pagamento não encontrado.'`).
  Simula na AbacatePay e processa a cobrança na hora (a mesma função do webhook): `200 { pagamentoId, vendaId,
  resultado }` (`resultado: 'confirmado'` quando a venda ficou paga). Com `PERMITIR_SIMULACAO_PIX=true` e uma chave que
  não é de teste, o servidor avisa na subida (`[gateway] PERMITIR_SIMULACAO_PIX=true com uma chave que não é de teste:
  a simulação fica desligada`).

---

## 12. Git

- Nunca commitar direto na `main`. Uma branch por tarefa, PR revisado pelo outro dev.
- Branch: `<tipo>/<modulo>-<descricao-curta>` → `feat/clientes-crud`, `feat/estoque-movimentacoes`, `fix/vendas-total`.
- Commits no padrão Conventional Commits, em português, com o módulo como escopo:
  - `feat(vendas): cria endpoint de cancelamento`
  - `fix(estoque): impede saldo negativo`
  - `refactor(catalogo): move módulo para src/modulos`
  - `chore(shared): adiciona helper comTransacao`
- Tipos: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`.
- Antes de abrir PR: `git pull --rebase origin main` e `npm run typecheck`.
- PR que toca arquivo de outro dono ou arquivo compartilhado: marcar o outro como revisor obrigatório.

## 13. Imagem principal do produto — 14/11/2026

Uma imagem por produto, sem galeria. `PUT /api/produtos/:id/imagem` recebe **somente** um arquivo no campo
multipart `imagem`; não recebe campos textuais, query, URLs, caminhos ou nomes de destino. `DELETE` no mesmo
caminho não recebe corpo/query. Ambos exigem `sid` válido, papel **atual** de admin e `Origin` igual a
`CORS_ORIGIN`, antes do multipart. Visitante `401`, cliente `403`, Origin ausente/incorreto `403`.

ID numérico segue a validação do catálogo (`1..2147483647`); inválido `400`, inexistente `404`.
Inativo existente pode receber/remover imagem e permanece inativo. As respostas são `200`, `no-store`, com
o mesmo DTO de detalhe administrativo já utilizado por `GET /api/produtos/:id?incluir_inativos=true`,
inclusive `ativo` e `ficha`. Exemplo abreviado de produto comum (os IDs dependem da base):

```json
{"id":42,"categoriaId":12,"categoria":"acessorios","nome":"Rede pequena","descricao":null,"marca":null,"preco":1999,"imagemUrl":"/api/midias/produtos/5b2c9174-799e-4384-a0ce-a55cf4e29e65.webp","emEstoque":false,"ativo":true,"ficha":null}
```

Remover retorna o mesmo DTO com `imagemUrl:null`. Remover de novo/produto sem imagem também retorna `200`,
sem modificar `atualizado_em`. Não muda preço, categoria, ficha, saldo ou ativação. Referência legada é
substituída/removida do produto, mas não vira caminho para exclusão de arquivo externo/asset.

| Limite/regra | Valor/comportamento |
|---|---|
| Formatos de entrada | JPEG, PNG e WebP **estáticos**, assinatura + formato decodificado + MIME/extensão coerentes |
| Arquivo | Até **5 MiB**, inclusive; excedente `413` |
| Requisição multipart inteira | Até 5 MiB + 64 KiB; excedente `413`; sem compressão HTTP |
| Dimensões/pixels | Até 4096 por eixo e 12.000.000 pixels, inclusive; excedente `400` |
| Quantidade | Um arquivo `imagem`, zero campos extras; inválido `400` |
| Saída | WebP reencodado, orientação aplicada, sRGB, sem metadados preservados; até 5 MiB |
| Recepção/processamento | 20 s para receber (`408`), timeout sharp 5 s por etapa; 2 uploads em curso por processo (`503`) |
| Frequência | 10 uploads/minuto/IP após guardas (`429`); não é quota distribuída |
| Espera de banco | lock 3 s / statement 5 s nas escritas (`503` para ocupação/timeout) |

SVG, GIF, APNG, WebP animado, bytes corrompidos e nomes maliciosos recebem `400` sem alterar a imagem atual.
Content-Type fora de multipart/compressão recebem `415`. Erro de armazenamento/configuração `503`;
falha inesperada do banco `500` genérico. Erros preservam `{erro,detalhes?}`, sem caminho/bytes/SQL/credenciais.
Timeout do decoder é cooperativo; não é isolamento do processo nativo. Limites de container complementam a API.
JSON global continua em 100 KiB, compressão rejeitada e corpo cru do webhook preservado.

`GET`/`HEAD /api/midias/produtos/<uuid>.webp` serve somente ID gerenciado atualmente referenciado por produto
**ativo**: `image/webp`, `nosniff`, `Cache-Control: public,max-age=31536000,immutable`. Não lista diretório;
URL inválida/órfã/antiga/inativa `404`, `no-store`. Substituição gera UUID/URL novos. Desativação/remoção não
revoga cópias já armazenadas em caches; admin não ganha endpoint de leitura de arquivo inativo neste incremento.

Identificador privado `imagem_arquivo_id` (migração nova `32_produto_imagem.sql`) fica separado de `imagem_url`;
nenhum DTO público ganha campo administrativo. Listas/detalhes/peixes preservam `imagemUrl` e `null`.
O diretório `IMAGENS_DIR` é externo/persistente; a API existente inicia sem ele, mas upload responde `503`.
Aplicar 32 **antes** do código novo, também em base existente; o runner de estoque continua somente 30/31.
Volume, backup, limpeza segura, falhas ambíguas de COMMIT e homologação:
[relatório de imagem principal](docs/imagem-principal-2026-11-14.md).
Exemplos: [produto-imagem.http](http/produto-imagem.http).

### Cartão de crédito e débito — checkout hospedado

`POST /api/vendas/:id/pagamentos` aceita `{ "metodo": "cartao" }` e retorna `201` com
`{ pagamentoId, metodo: "cartao", url, expiraEm }`. Sem modalidade, mantém a resposta Pix existente.
Modalidade diferente de `pix` e `cartao` responde `422`. Valor, frete, cliente e prazo são lidos no servidor.
A consulta, os webhooks `checkout.*`, as repetições e os estornos estão descritos em
[Pagamento com cartão](docs/pagamento-cartao.md). Aplicar `36_pagamentos_cartao.sql` antes de ativar.


### Concluir o Pix de demonstração pela tela do cliente

`GET /api/pagamentos/configuracao` retorna `{ simulacaoPix: boolean }` com `Cache-Control: no-store`.
Só retorna `true` quando `PERMITIR_SIMULACAO_PIX=true` e `GATEWAY_ACCESS_TOKEN` tem o prefixo de teste `abc_dev_`.

`POST /api/vendas/:id/simular-pagamento` exige Origin, sessão e limite de pagamentos. Usa exclusivamente
pedido e Pix pendente do cliente autenticado, recusa pedido de outra conta com `404`, e pedido vencido ou
cancelado com `409`. Fora do modo de simulação retorna `404` antes das guardas. Não lê valor, status ou
identificador de pagamento do body. Responde com o detalhe atual da compra; repetição após confirmação
não gera nova simulação. Nenhum dado de chave ou identificador de cobrança é exposto.

A operação chama o endpoint Dev da AbacatePay e reconsulta a cobrança antes de aprovar. Se o gateway
continuar pendente ou falhar, a compra não é apresentada como paga. A confirmação em produção permanece
automática por webhook autenticado ou reconsulta ao gateway, sem intervenção administrativa.
