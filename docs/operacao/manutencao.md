# Manutenção da VPS existente

Atualizado em 16/12/2026. Destino: instalação HostGator com Ubuntu 22.04,
Docker Compose, Caddy e PostgreSQL 17; site e API em https://aquarilandia.com.br.
Execute os comandos na VPS, salvo indicação diferente. Não use um roteiro de demonstração
para atualizar esta loja. Este documento não é um registro de execução dos comandos.

## Antes de atualizar

Identifique a versão a publicar e o responsável pela janela de atualização.
O código precisa estar revisado, testado e disponível no repositório. Confira se o lote
inclui migração SQL ou mudança de configuração. Não copie o modelo sobre `.env.producao`.

```bash
cd ~/Aquarilandia
git status --short
git log -1 --oneline
cd backend
sudo /usr/local/sbin/aquarilandia-backup
```

Se houver alteração local inesperada, investigue antes de continuar; não use reset ou
limpeza automática. Se o backup falhar, pare. Baixe uma cópia externa protegida e confira
o checksum conforme [backup e restauração](../../backend/docs/backup-producao.md).

## Atualizar o código e conferir configuração

```bash
cd ~/Aquarilandia
git pull --ff-only origin fix/integracao-main-20261119
git log -1 --oneline
cd backend
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml config --quiet
```

Confirme que o commit é o esperado. Se o pull não puder avançar diretamente ou houver erro,
pare e investigue. O `config --quiet` valida a composição sem imprimir o ambiente completo.
Nunca envie conteúdo de `.env.producao`, tokens ou logs com dados de clientes ao chat.

Na mudança para atendimento e retirada somente no Centro, atualize na VPS o campo
`MELHOR_ENVIO_CEP_ORIGEM=36307304` de `.env.producao` antes de recriar a aplicação.
Atualizar apenas o código/modelo de ambiente não muda a origem configurada na VPS.
No Melhor Envio, confira também o remetente das etiquetas: Rua Antônio Rocha, 27,
Centro, São João del-Rei/MG, CEP 36307-304, telefone (32) 99956-2359.
Essa mudança não requer migração SQL: snapshots de pedidos antigos permanecem preservados.

## Migrações, quando o lote incluir mudanças no banco

A separação em Testes e Tratamento inclui a migração `39_categorias_testes_tratamento.sql`.
Aplique-a antes de subir a nova app: ela renomeia a categoria existente, adiciona Testes
e permite acidificante/alcalinizante na ficha. Preserva IDs, produtos e fichas anteriores.
O slug interno `condicionadores` continua válido para preservar links e o contrato da API.
Na loja, os links são gerados com `categoria=tratamento`; endereços antigos são
normalizados pelo frontend sem perder os outros filtros ou criar passos extras no histórico.
A migração `40_reclassificar_testes_agua.sql` corrige a classificação dos testes antigos
identificados pelo tipo de ficha, mantendo códigos, preços, estoque e referências de pedidos.
O runner aplica ambas na ordem. Não pula a 40 num banco que já recebeu a 39.

Na instalação que já tem o registro/checksum de migrações e o usuário restrito preparados:

```bash
sudo python3 scripts/operacao_producao.py migrar
sudo python3 scripts/operacao_producao.py verificar
```

Aplicar **antes** de subir a app que exige o esquema novo. Se houver erro, não prossiga.
O runner verifica os checksums e aplica as migrações novas em transação. Ele também
prepara as permissões do usuário restrito já configurado para as tabelas novas.

`--adotar-existente`, `restringir-banco` e `rotacionar-admin` pertencem à preparação/transição
do ambiente e não são etapas de todo deploy. Para uma base antiga sem registro de migrações,
leia [a transição de segurança](../../backend/docs/entrega-seguranca.md) e confira o esquema
antes de adotar. Não altere arquivos SQL que já foram registrados/aplicados.

## Publicar e validar

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml ps
curl -fsS https://aquarilandia.com.br/api/health
```

App e banco devem ficar saudáveis; o health deve retornar `status: ok` e `banco: ok`.
Esses sinais não substituem a conferência dos fluxos alterados: login administrativo,
catálogo, carrinho, frete, retirada e interface mobile, conforme o lote. Não realize
pagamentos/estornos reais como teste sem combinar com a dona da conta.

Um lote só de frontend, como a consulta de reposição pelo WhatsApp, não requer migração.
Após mudar credenciais, dados ou o procedimento de backup, gere e proteja uma cópia externa
atualizada. Se a rotina de backup mudou no repositório, a cópia instalada em
`/usr/local/sbin/aquarilandia-backup` também precisa ser atualizada conforme seu roteiro.

## Falhas, acesso e diagnóstico

Se a sessão SSH cair, reconecte e consulte `docker compose ... ps` antes de supor que o build
terminou. Saúde sem erro não comprova qual commit gerou a imagem; confira a versão e o fluxo.
Leia apenas os logs necessários, ocultando dados pessoais e segredos antes de compartilhá-los.

Não use `down -v`, `db:reset`, um `.env` antigo ou restauração sobre a produção como tentativa
de corrigir uma falha de deploy. Reverter código e restaurar banco são operações diferentes:
migrações aditivas, fila de e-mail e credenciais podem exigir um plano próprio. Valide qualquer
restauração em banco isolado antes de uma intervenção no ambiente real.

## Referências

- [Banco e pagamentos reais](../../backend/docs/producao-real.md).
- [Backup e restauração](../../backend/docs/backup-producao.md).
- [Catálogo de scripts](scripts.md).
- [Google e favicon](../../backend/docs/busca-google.md).
