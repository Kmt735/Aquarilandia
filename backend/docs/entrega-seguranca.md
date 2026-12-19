# Publicação das correções de segurança — dezembro de 2026

**Transição específica de segurança de dezembro, não checklist de todo deploy.** Depois
que a migração e a separação de credenciais estiverem aplicadas, use a
[manutenção de rotina](../../docs/operacao/manutencao.md). Resultados e pendências
registrados abaixo descrevem a revisão em sua data; regras comerciais atuais estão no
[guia da loja](../../docs/operacao/loja.md).

Este roteiro é para a instalação existente na VPS HostGator, Ubuntu 22.04, com
site/API no mesmo domínio, Caddy e PostgreSQL 17 no Docker. As correções locais
precisam ser enviadas ao repositório antes de executar os passos na VPS.

## O que muda

- Conciliação procura Pix pelo `externalId` e cartão pela referência persistida,
  mesmo quando o identificador da cobrança não foi salvo. A recuperação só consulta:
  não cria cobrança e não confia em valor/status enviado pelo navegador.
- A migração 38 cria a fila de avisos. O histórico e a intenção de notificar são
  gravados na mesma transação. Falhas têm até oito tentativas; avisos da mesma venda
  conservam a ordem. O envio usa chave de idempotência do Resend. Não há promessa de
  entrega exatamente uma vez: falhas prolongadas devem ser verificadas pelo operador.
- Mensagens aguardando reenvio conservam o conteúdo original para a idempotência.
  O conteúdo é apagado ao terminar/esgotar as tentativas e na anonimização da conta.
  Não há reenvio retroativo dos pedidos anteriores à migração.
- A aplicação passa a receber somente suas próprias variáveis, sem `DB_PASSWORD`
  administrativo. O papel de execução não recebe superusuário, criação de papéis,
  criação de banco nem criação de tabelas.
- Produção comercial exige chave `abc_prod_`, simulação desligada e Melhor Envio
  em produção quando ativo. Demonstração passa a exigir `MODO_DEMONSTRACAO=true`
  explicitamente e chave de teste. O script de dados demo é bloqueado na loja real.
- O healthcheck de produção exige o esquema 38 e a tabela da fila. Uma conexão
  bem-sucedida com um banco antigo não basta para considerar o contêiner saudável.
- Logs dos três serviços têm limite de 10 MB por arquivo e três arquivos por serviço.
  Webhooks com autenticação criptográfica válida não entram no limitador de inválidos.
- O VLibras usa uma versão explícita do plugin, com permissões CSP específicas.
  O iframe do avatar não altera a proteção contra enquadramento do próprio site.
- O backup preserva uma cópia diária local por sete dias e a cópia atual. A cópia
  externa continua manual, conforme a decisão do responsável.

## Publicar na VPS

Execute cada etapa separadamente e pare se houver erro. Não use `down -v`, não
recrie o volume do PostgreSQL e não aplique o bootstrap antigo em um banco com dados.

1. Na VPS, faça o backup com a rotina já instalada e baixe uma cópia externa protegida.

```bash
cd ~/Aquarilandia/backend
sudo /usr/local/sbin/aquarilandia-backup
```

2. Atualize a branch utilizada pelo projeto, depois de as alterações estarem commitadas
e publicadas. Confira o commit, sem executar comandos de reset ou limpeza.

```bash
cd ~/Aquarilandia
git status --short
git pull --ff-only origin fix/integracao-main-20261119
git log -1 --oneline
cd backend
```

3. Confira privadamente `.env.producao`: `NODE_ENV=production`,
`MODO_DEMONSTRACAO=false`, `PERMITIR_SIMULACAO_PIX=false`, chave real da conta
correta e Melhor Envio em `producao`. Não substitua o arquivo pelo modelo e não
envie seu conteúdo ao chat. Preserve `DB_USER`, `DB_NAME` e o volume existente.

```bash
chmod 600 .env.producao
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml config --quiet
```

4. Registre o esquema existente e aplique a migração aditiva. `--adotar-existente`
é uma confirmação explícita de que esta é a base da versão anterior: o script
confere colunas essenciais antes de registrar os arquivos antigos, sem reaplicá-los.
Migrações novas são transacionais; alterações posteriores em arquivos registrados
são recusadas pelos checksums. Banco antigo/incompleto precisa de análise antes.

```bash
sudo python3 scripts/operacao_producao.py migrar --adotar-existente
sudo python3 scripts/operacao_producao.py verificar
```

5. Prepare o usuário restrito. O script gera senha no servidor, concede acesso
às tabelas/sequências, testa conexão e atualiza `DATABASE_URL` atomicamente com
permissão 600. Não imprime credenciais. Não altera nem remove o usuário administrativo.

```bash
sudo python3 scripts/operacao_producao.py restringir-banco
```

6. Publique a imagem e as configurações. O Compose pode recriar os contêineres para
aplicar os limites de log; os volumes persistentes são preservados.

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml ps
```

7. Com a app saudável, faça a conferência de privilégios abaixo. Confirme que o
**processo em execução** usa o papel restrito e não recebe `DB_PASSWORD`.
Somente depois invalide a senha administrativa anterior. Alterar o arquivo de ambiente
sozinho não troca a conexão do contêiner antigo: rotacionar antes de recriá-lo pode
interromper conexões da versão anterior. Esta operação vale para o banco desta VPS;
outros ambientes que tenham reutilizado a senha histórica precisam de conferência própria.

```bash
sudo python3 scripts/operacao_producao.py rotacionar-admin
```

A senha é alterada no PostgreSQL e no arquivo privado; o ambiente do contêiner `db`
será sincronizado na próxima recriação. A app já usa sua credencial própria.

8. Instale a versão revisada da rotina local de backup e gere uma cópia atualizada,
que inclui as novas credenciais. O timer existente usa esse mesmo caminho.

```bash
sudo install -o root -g root -m 700 scripts/backup-producao.sh /usr/local/sbin/aquarilandia-backup
sudo /usr/local/sbin/aquarilandia-backup
sudo systemctl list-timers aquarilandia-backup.timer --no-pager
```

Baixe a cópia externa e confira seu checksum; o pacote contém dados e credenciais.
Consulte [backup-producao.md](backup-producao.md) para recuperação em banco descartável.

## Conferir depois da publicação

O comando abaixo consulta apenas privilégios, versão e quantidades de pendências.
Não imprime senhas, nomes de clientes nem identificadores externos de cobranças.

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec -T app node --input-type=module -e '
import {db} from "./dist/config/db.js";
try {
  console.table((await db.query("SELECT current_user,rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user")).rows);
  console.log("Credencial administrativa na app:", Boolean(process.env.DB_PASSWORD));
  console.table((await db.query("SELECT status,count(*)::int AS quantidade FROM notificacoes_pedido WHERE encerrada_em IS NULL GROUP BY status")).rows);
  console.log("Cobranças sem vínculo:", (await db.query("SELECT count(*)::int AS n FROM pagamentos WHERE gateway_cobranca_id IS NULL")).rows[0].n);
} finally { await db.end(); }
'
curl -fsSI https://aquarilandia.com.br
curl -fsS https://aquarilandia.com.br/api/health
```

Esperado: papel restrito sem privilégios administrativos, credencial administrativa
ausente da app e health `ok`. Cobranças sem vínculo podem representar tentativas que
nunca criaram cobrança; a contagem isolada não comprova dinheiro recebido.

Confira também login da dona, criação/edição de produto e estoque, cotação local e
nacional, retirada em Matosinhos e avisos de status. Testes com pagamento real ou
estorno continuam exigindo combinação com a dona da conta.

## Falhas e reversão

- Migração com erro faz rollback; não continue para a imagem nova sem sucesso.
- Falha de preparação do papel não altera `DATABASE_URL`. Se houver falha de disco
  depois de uma operação no PostgreSQL, pare e preserve o arquivo privado de ambiente.
- Não restaure `.env` antigo depois de rotacionar a senha administrativa.
- Não apague a migração 38 para reverter código: ela é aditiva. Uma versão anterior
  pode enviar e-mails diretamente enquanto o trigger acumula avisos; por isso uma
  reversão exige conferir a fila antes de voltar à versão nova, evitando reenvios.
- Avisos esgotados têm `ultimo_erro` preenchido e `enviada_em` nulo. Investigue o
  provedor e faça atendimento manual; não zere tentativas em massa.
- Valores novos do frete local e validação técnica do montador continuam dependendo
  da dona. Não foram inventadas tarifas nem alterados critérios de aquarismo.

## Validação local em 16/12/2026

- Node 22.24.0, dependências instaladas do lockfile em cópias temporárias, pelo cache offline.
- Backend: 1.483 testes unitários/HTTP aprovados; type-check e build aprovados.
- PostgreSQL 17 descartável: 692 testes de integração aprovados, sem cenários ignorados.
- Frontend: nove arquivos de testes aprovados, lint e build de produção conferidos.
- Mobile Chromium local, 320 e 360 px: 44 cenários distintos aprovados após corrigir
  cabeçalho, cartões/termos do guia e a sincronização do teste de upload. Os quatro
  cenários afetados do guia/montador foram reexecutados e passaram nos dois tamanhos.
  As requisições externas dos testes são bloqueadas; pagamentos e e-mails usam fixtures.
- CLI da VPS testada em projeto Docker descartável sem rede: adoção do esquema,
  reaplicação, criação do papel restrito, rotação administrativa e rejeição de checksum divergente.
- Dump restaurado e consultado em outro cluster de teste, usando `--no-owner --no-privileges`.
- Alterações não aplicadas à VPS por esta revisão. Valores novos de entrega local continuam pendentes da loja.
- Safari/WebKit não executado: navegador ausente; a revisão automática de aprovação
  bloqueou o download devido à restrição de chamadas externas da auditoria anterior.
  Consulta atualizada ao banco de vulnerabilidades do npm também não foi realizada.
  Não interpretar instalação/build aprovados como resultado de auditoria online de dependências.

## Referências das integrações

A recuperação usa o filtro `externalId` documentado em
[listTransparent da AbacatePay](https://www.abacatepay.com/mcp).
As permissões do iframe/fontes do VLibras seguem a
[documentação oficial de CSP](https://www.vlibras.gov.br/doc/widget/installation/content-security-policy.html).
