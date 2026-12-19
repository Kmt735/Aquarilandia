# Limpeza de sobras confirmadas — 16/12/2026

Escopo: arquivos sem consumidores identificados por imports estáticos/dinâmicos,
rotas, testes, configurações, scripts e geração de documentação. A revisão foi
repetida antes da remoção. Não houve limpeza de banco, volumes, histórico Git ou
arquivos privados de ambiente.

## Retirado

| Grupo | Arquivos / motivo |
|---|---|
| Componentes sem consumidores | `frontend/src/components/atoms/CloseButton.jsx`, `frontend/src/components/ui/card.jsx`, `frontend/src/components/ui/toggle.jsx`. Não são o CardItem nem as ações de fechar do Dialog/Sheet atuais. |
| Catálogo legado | `frontend/src/data/peixes.js` e `frontend/src/data/produtos.js`. O catálogo atual usa a API ou o mock explícito `catalogo-api.js`. |
| Mocks legados | `frontend/src/mocks/avaliacoes-produto.js`, `catalogo.js`, `conta.js`, `frete.js`, `pedidos.js`. Não eram usados pelo aplicativo nem pelos testes atuais. |
| Status administrativo antigo | `frontend/src/utils/statusAdminPedido.js`. A tela atual usa `utils/statusPedido.js`. |
| Cópias compactadas do código | `frontend/components.zip` e `frontend/vite.config.zip`. Eram árvores paralelas antigas, uma incluindo build e outro ZIP. |
| Manifests npm isolados da raiz | `package.json` e `package-lock.json`. Só declaravam Argon2; não havia scripts nem workspaces. A dependência efetiva permanece em `backend/package.json`. |
| Dados dentro de configuração | Exportação `peixes` no fim de `frontend/eslint.config.js`, sem consumidor. A configuração agora termina nas regras do lint. |
| Dependência redundante | Pacote npm `cn` retirado dos manifests do frontend. A função local `cn` continua em `src/lib/utils.js`, usando clsx/tailwind-merge. |

Os 15 arquivos retirados somavam **3.281.891 bytes**, sem contar a redução do bloco
no ESLint e dos manifests do frontend. Essa medida é do conteúdo rastreado, não do
bundle, do histórico ou de espaço garantido no disco da VPS. ZIPs e código sem uso
não eram baixados pelo cliente como parte da aplicação.

Antes da exclusão foi feita uma cópia desses arquivos e dos manifests alterados em
`/tmp/aquari-sobras-confirmadas-ui5ocvnv/`, fora do projeto, com manifesto de tamanhos
e hashes. É uma salvaguarda local temporária, não um backup permanente do sistema.
Os arquivos também permanecem nas versões anteriores do Git; o histórico não foi reescrito.

O lockfile foi atualizado offline, sem instalar pacotes nem executar scripts de instalação.
Foi conferido que nenhuma versão/integridade dos pacotes restantes mudou. A entrada
`engines` do aplicativo foi sincronizada pelo npm com o Node 22 já exigido no manifest.

## Preservado

- PDFs, fontes editáveis, visuais, protótipos e decisões acadêmicas.
- Imagens originais da loja/marca, mesmo as que não participam do build atual.
- Todas as migrações SQL, dados históricos e scripts operacionais.
- `mocks/catalogo-api.js`, seu helper de simulação e os testes que usam esse modo.
- `mocks/avaliacoes.js`, cujos intervalos de lembrete ainda são consumidos.
- A função `cn` local e as dependências de UI realmente utilizadas.

`frontend/*.zip` foi adicionado ao `.gitignore` para evitar novas cópias paralelas.
Os documentos datados que mencionam arquivos antigos foram preservados como histórico;
o [índice atual](README.md) e o [guia de mocks](../frontend/src/mocks/LEIA-ME.md) distinguem
o que permanece em uso. Novos arquivos não foram agrupados em um ZIP dentro do repositório.

## Validação deste lote

- Frontend: lint, 121 testes e build aprovados; os testes de catálogo/montagem incluem o mock preservado.
- Backend: typecheck, build e 1.485 testes unitários/HTTP aprovados, sem ignorados.
- Nova análise de imports: nenhum destino local ausente; referências a `dist` e dependências
  foram conferidas nos arquivos gerados/instalados, sem classificá-las como código morto.
- Manifest e lockfile do frontend consistentes, sem mudança de versão dos pacotes restantes.
- 332 links locais de documentação conferidos, sem destinos ausentes; `git diff --check` aprovado.

Os comandos foram executados com o Node 20.19.2 disponível localmente. O requisito do
projeto continua Node 22, inclusive no Docker; esta limpeza não altera a toolchain.
Integração PostgreSQL e E2E não foram reexecutados neste lote de remoção de código sem
consumidores. Nenhum banco/servidor/provedor de produção foi acessado. Publicação e
conferência da versão em produção são etapas separadas.
