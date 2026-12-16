# Deploy — Aquarilândia no ar (VPS + Docker + Caddy)

**Instalação atual (HostGator, Ubuntu 22.04):** para atualizar a loja existente,
siga [Publicação das correções de segurança](entrega-seguranca.md). Este guia abaixo
preserva também o roteiro histórico de primeira instalação/demonstração.

Para **vendas reais**, siga também [Banco e AbacatePay de produção](producao-real.md).
As etapas de dados e pagamentos de demonstração deste guia usam Dev mode e não habilitam cobranças reais.

Antes da primeira publicação, leia [correções e contratos de 17/11/2026](correcoes-pre-deploy-2026-11-17.md).
Retirada e transporte: [migração 35, cadastro de embalagens e tarifas por serviço](entrega-logistica-2026-11-17.md).
Sem tabela comercial aprovada, deixe `FRETE_TRANSPORTE_JSON` vazia: somente retirada fica disponível em produção.

Roteiro para colocar o site no ar, num VPS Ubuntu (Hostinger) com domínio próprio. Siga **na ordem**, sem pular
passo. Cada bloco de comandos diz onde rodar: **no seu computador** ou **no servidor**. Decisão e motivos: D-53, em
`docs/decisoes.md`.

O que fica no ar, num servidor só:

```
internet ──443/80──▶ Caddy (HTTPS automático) ──▶ app (site + API, porta 3333 só na rede do Docker) ──▶ Postgres
                                                                                        (rede interna, sem porta)
```

- O site e a API ficam no **mesmo endereço** (`https://SEU_DOMINIO` e `https://SEU_DOMINIO/api`). O cookie de sessão
  (`httpOnly`, `SameSite=Lax`, `Secure`) depende disso.
- Só o Caddy abre portas (80 e 443). A app e o Postgres não publicam porta nenhuma.

Você vai precisar de:
- o VPS com Ubuntu 24.04, o IP dele e o acesso inicial;
- o domínio comprado, com acesso ao painel de DNS;
- a conta recebedora da AbacatePay verificada e a chave de produção (`abc_prod_`) para vendas reais;
  para uma demonstração isolada, usar Dev mode (`abc_dev_`);
- uma conta no **Resend** (e-mails: recuperação de senha e avisos de compra; plano gratuito);
- cerca de 1 hora.

> **Nunca** mande senha, chave ou o conteúdo do `.env.producao` por chat, e-mail ou print. Tudo que é segredo é gerado
> **no servidor** e fica só lá.

---

## 1. Servidor

### 1.1 Usuário sem root e SSH só com chave

**No seu computador**, se ainda não tiver uma chave SSH:

```bash
ssh-keygen -t ed25519 -C "deploy-aquarilandia"
```

**No servidor**, entrando como root uma única vez (`ssh root@IP_DO_VPS`):

```bash
adduser deploy                 # escolha uma senha forte (vai ser pedida no sudo)
usermod -aG sudo deploy
```

**No seu computador**, copie a chave para o usuário novo e teste:

```bash
ssh-copy-id deploy@IP_DO_VPS
ssh deploy@IP_DO_VPS          # precisa entrar SEM pedir a senha da conta
```

**No servidor** (já como `deploy`), desligue o login por senha e o login de root:

```bash
sudo nano /etc/ssh/sshd_config.d/10-seguranca.conf
```

Conteúdo do arquivo:

```
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
```

```bash
sudo sshd -t && sudo systemctl restart ssh
```

> **Antes de fechar a sessão atual**, abra um **segundo terminal** e confira que `ssh deploy@IP_DO_VPS` ainda entra.
> Se não entrar, conserte pela sessão que ainda está aberta. Fechar as duas sem testar pode trancar você para fora.

### 1.2 Firewall (ufw)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable
sudo ufw status verbose
```

> **Atenção:** o Docker escreve regras próprias no firewall para toda porta **publicada** (`ports:` no compose), e
> elas passam por cima do ufw. Por isso a proteção de verdade é que nenhum serviço do `docker-compose.prod.yml`, além do
> Caddy, publica porta. **Nunca** acrescente `ports:` no `db` nem no `app`.

### 1.3 Atualizações automáticas de segurança

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades   # responda "Sim"
```

### 1.4 Docker (repositório oficial)

```bash
sudo apt install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker version            # precisa ser 28 ou mais novo (a rede interna usa o modo "isolated")
```

Rode o Docker sempre com `sudo`. **Não** ponha o usuário no grupo `docker`: quem está nesse grupo vira root na prática.

---

## 2. Domínio

No painel de DNS do domínio, crie um registro **A** com nome `@` (ou o subdomínio que for usar), valor = o IP do VPS,
e TTL baixo (300). Se houver um registro **AAAA** (IPv6) apontando para outro lugar, apague-o: o Caddy pode tentar o
certificado por ele e falhar.

Espere propagar e confira **no seu computador**:

```bash
dig +short SEU_DOMINIO        # tem que responder o IP do VPS
```

Só siga quando o `dig` responder o IP certo. Sem isso, o Caddy não consegue o certificado.

---

## 2b. Resend (e-mail)

Sem e-mail configurado, o servidor **não sobe** em produção (D-54). No painel do Resend (resend.com):

1. **Domains → Add Domain**: o mesmo domínio do site (ou um subdomínio, ex.: `mail.SEU_DOMINIO`).
2. O Resend mostra os registros DNS (TXT de SPF e DKIM, e um MX): crie **cada um** no painel de DNS do domínio,
   copiando nome e valor exatamente como aparecem.
3. Espere e clique em **Verify**. Só siga quando o domínio aparecer como **Verified**: sem isso, o Resend recusa o envio
   (`HTTP 403`) e nenhum e-mail sai.
4. **API Keys → Create API Key**, com permissão **Sending access** (só envio), restrita a esse domínio. A chave começa
   com `re_` e só aparece uma vez: cole direto no `.env.producao` do servidor (passo 3), nunca em chat.
5. O remetente (`EMAIL_REMETENTE`) é um endereço **desse domínio verificado**, ex.:
   `Aquarilândia <nao-responda@SEU_DOMINIO>`. Um endereço de outro domínio (ex.: um Gmail) é recusado pelo Resend.

---

## 3. Código e variáveis

**No servidor:**

```bash
cd ~
git clone https://github.com/Kmt735/Aquarilandia.git
cd Aquarilandia
git switch main
cd backend
cp .env.producao.example .env.producao
chmod 600 .env.producao
```

Gere os segredos **aqui no servidor** (cada comando mostra um valor novo; copie para o arquivo e não guarde em mais
lugar nenhum):

```bash
openssl rand -hex 32          # senha do banco (DB_PASSWORD e dentro do DATABASE_URL)
openssl rand -hex 32          # GATEWAY_WEBHOOK_SECRET (o mesmo vai no painel da AbacatePay, passo 6)
```

```bash
nano .env.producao
```

Troque **todo** `TROQUE_*`:

| Variável | Valor |
|---|---|
| `DOMINIO` | o domínio, sem `https://` (ex.: `loja.exemplo.com.br`) |
| `CORS_ORIGIN`, `FRONTEND_URL`, `API_URL` | `https://` + o domínio (os três iguais) |
| `DB_PASSWORD` | o primeiro `openssl rand -hex 32` |
| `DATABASE_URL` | usuário de execução restrito, preparado por `scripts/operacao_producao.py restringir-banco`; veja `producao-real.md` |
| `GATEWAY_ACCESS_TOKEN` | a chave de **produção** da conta recebedora (`abc_prod_...`); `abc_dev_...` somente para demonstração isolada |
| `GATEWAY_WEBHOOK_SECRET` | o segundo `openssl rand -hex 32` |
| `EMAIL_API_KEY` | a chave do Resend (`re_...`, passo 2b) |
| `EMAIL_REMETENTE` | um endereço do domínio verificado, ex.: `Aquarilândia <nao-responda@SEU_DOMINIO>` |
| `PERMITIR_SIMULACAO_PIX` | `true` **só** para a demonstração (com a chave de teste) |
| `MODO_DEMONSTRACAO` | `false` na loja real; `true` explicitamente para demonstração isolada com chave de teste |

Confira que não sobrou nenhum placeholder (o comando não imprime os valores):

```bash
grep -c TROQUE .env.producao   # tem que dar 0
```

Use uma senha nova por ambiente; não reutilize a senha dos primeiros exemplos do repositório, que continua no
histórico Git. Em banco já criado, editar o arquivo não altera a senha do usuário: veja a seção 10 para a rotação.

---

## 4. Subir

**No servidor**, de dentro de `~/Aquarilandia/backend` (o primeiro build leva alguns minutos):

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml ps
```

Os três serviços (`db`, `app`, `caddy`) precisam aparecer como `running` (o `db` e o `app` como `healthy`). Depois:

```bash
curl -s https://SEU_DOMINIO/api/health          # {"status":"ok","banco":"ok"}
curl -sI http://SEU_DOMINIO | head -1           # 308: o HTTP redireciona para o HTTPS
```

Abra `https://SEU_DOMINIO` no navegador: o cadeado tem que aparecer, sem aviso de certificado.

Se der errado, consulte os logs sem publicá-los (logs antigos podem conter credenciais):

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml logs --tail=50 app
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml logs --tail=50 caddy
```

- `Variável de ambiente obrigatória ausente: X` ou `inválida: X` → corrija o `X` no `.env.producao` e rode o `up -d` de
  novo (com `EMAIL_API_KEY` ou `EMAIL_REMETENTE` ausentes ou inválidas, o servidor não sobe: passo 2b).
- O Caddy reclama do certificado → o DNS ainda não propagou (passo 2) ou a porta 80 está fechada (passo 1.2).

---

## 5. Dados de demonstração

**No servidor.** As senhas são digitadas sem aparecer na tela e não vão para o histórico:

```bash
read -s -p "Senha do admin: " SENHA_ADMIN && echo
read -s -p "Senha do cliente de demonstração: " SENHA_CLIENTE && echo
export SENHA_ADMIN SENHA_CLIENTE
sudo -E docker compose --env-file .env.producao -f docker-compose.prod.yml exec \
  -e DEMO_API_URL=http://localhost:3333 -e SENHA_ADMIN -e SENHA_CLIENTE \
  app node dist-scripts/scripts/dados-demo.js
unset SENHA_ADMIN SENHA_CLIENTE
```

O script cria (ou só confere, se já existir):
- o admin `admin.demo@exemplo.com`;
- o cliente `cliente.demo@exemplo.com`, com endereço em São João del Rei;
- 8 produtos com estoque, em Peixes, Rações e Acessórios.

Ele imprime só os e-mails, e pode rodar de novo sem duplicar nada. Para outros e-mails, acrescente
`-e DEMO_ADMIN_EMAIL=... -e DEMO_CLIENTE_EMAIL=...`. Guarde as duas senhas num gerenciador de senhas.

---

## 6. AbacatePay (webhook)

No painel da AbacatePay, **em modo de produção** para vendas reais (Dev mode só para demonstração), cadastre o webhook:

- **URL:** `https://SEU_DOMINIO/api/pagamentos/webhook`
- **Secret:** o `GATEWAY_WEBHOOK_SECRET` do `.env.producao`. É um segredo **novo**, gerado no passo 3: não reaproveite
  o do túnel de desenvolvimento.
- **Eventos:** `transparent.completed`, `transparent.refunded`, `transparent.disputed`, `transparent.lost`,
  `checkout.completed`, `checkout.refunded`, `checkout.disputed` e `checkout.lost`.

Para ver o segredo sem imprimir o resto do arquivo: `grep '^GATEWAY_WEBHOOK_SECRET=' .env.producao`. Copie direto do
terminal para o painel.

Mudou alguma variável do `.env.producao` depois de subir? Aplique com:

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d
```

---

## 7. Checklist da demonstração isolada (não executar no banco de vendas reais)

1. **Cliente:** em `https://SEU_DOMINIO`, entre com o cliente de demonstração, ponha um produto no carrinho, escolha a
   entrega e feche a compra.
2. **Pix:** gere o código Pix; o QR code aparece.
3. **Simulação:** com o admin, chame `POST /api/pagamentos/<id>/simular` (veja `http/clientes-vendas.http`). A compra
   fica paga.
4. **Webhook chegando:** faça outra compra e simule o pagamento. Em segundos, um evento `transparent.completed`
   processado aparece em:
   ```bash
   sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec db \
     psql -U aquarilandia -d aquarilandia -c "SELECT tipo, processado_em, tentativas FROM eventos_webhook ORDER BY id DESC LIMIT 3"
   ```
5. **Cancelamento:** cancele uma compra paga pelo cliente; o estorno volta e a compra fica cancelada.
   **E-mail:** o cliente de demonstração recebe os avisos (pagamento confirmado, compra cancelada). Peça também
   "Esqueci a senha" com o e-mail dele: o link chega em segundos. Não chegou? Veja no painel do Resend (**Emails**) o
   status do envio e se o domínio continua **Verified**; o log da app só diz `falha ao enviar`, sem o e-mail.
6. **Admin:** com o admin, liste as vendas (`GET /api/vendas`) e avance uma para `em_separacao`.
7. **Cabeçalhos** (no seu computador):
   ```bash
   curl -sI https://SEU_DOMINIO | grep -iE 'strict-transport|content-security|x-content-type|referrer-policy'
   ```
   Os quatro têm que aparecer; `Referrer-Policy` precisa ser `no-referrer`, inclusive na página
   `/redefinir-senha?token=fixture`.
8. **Postgres fechado** (no seu computador, de FORA do servidor). Os dois têm que falhar:
   ```bash
   nc -vz -w 5 SEU_DOMINIO 5432       # tem que dar timeout ou "refused"
   nc -vz -w 5 SEU_DOMINIO 3333       # a app também não pode responder direto
   ```
9. **Logs sem dados sensíveis.** Depois de aplicar a configuração nova do Caddy (seção 8), envie um pedido com
   valores **fictícios**. O `401` é esperado: o segredo não é o cadastrado. Não use segredos reais neste teste:
   ```bash
   curl -sS -o /dev/null -w '%{http_code}\n' -X POST \
     'https://SEU_DOMINIO/api/pagamentos/webhook?webhookSecret=AUDITORIA_QUERY' \
     -H 'X-Webhook-Secret: AUDITORIA_HEADER' \
     -H 'X-Webhook-Signature: AUDITORIA_ASSINATURA' \
     -H 'Referer: https://SEU_DOMINIO/redefinir-senha?token=AUDITORIA_RECUPERACAO' \
     -H 'Cookie: sid=AUDITORIA_COOKIE'
   ```
   **No servidor**, confira os logs recentes. O `grep` precisa mostrar `0`; o caminho
   `/api/pagamentos/webhook` e o status continuam registrados, mas query string, segredo, assinatura, Referer e
   cookies não. A captura temporária fica privada, inclusive se houver logs antigos sensíveis:
   ```bash
   umask 077
   arquivo_logs=$(mktemp /tmp/aquarilandia-logs.XXXXXX)
   sudo docker compose --env-file .env.producao -f docker-compose.prod.yml logs --since 2m > "$arquivo_logs" 2>&1
   grep -Ec 'AUDITORIA_(QUERY|HEADER|ASSINATURA|RECUPERACAO|COOKIE)|webhookSecret=|sid=' "$arquivo_logs"
   rm -- "$arquivo_logs"
   ```
10. **Depois da demonstração:** volte `PERMITIR_SIMULACAO_PIX=false` e rode o `up -d`. A rota de simulação deixa de
    existir (404).

---

## 8. Atualizar o site

**No servidor**, de dentro de `~/Aquarilandia/backend`:

```bash
git pull
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build
```

Se `Caddyfile` mudou, recrie também o Caddy para remontar e carregar o arquivo novo. O `up -d --build` sozinho não
garante isso, porque o proxy usa uma imagem pronta e lê a configuração na inicialização:

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --no-deps --force-recreate caddy
```

A correção de logs e `Referrer-Policy` não muda rotas, payloads ou códigos HTTP e não exige migração de banco.
O navegador deixa de mandar `Referer`; `Origin`, usado pela proteção CSRF da API, continua funcionando.

> **Banco:** os arquivos de `db/init` só rodam na **primeira** subida (volume vazio). Se a atualização trouxer um
> arquivo SQL novo (ex.: `23_*.sql`), aplique à mão, como diz o topo dele:
> `sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec -T db psql -U aquarilandia -d aquarilandia < db/init/23_xxx.sql`
>
> **Nunca** rode `down -v` em produção: o `-v` apaga o volume do banco (todas as vendas e contas).

---

## 9. Backup do banco

**No servidor** (gera o arquivo do dia):

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec -T db \
  pg_dump -U aquarilandia -d aquarilandia --format=custom > ~/backup-$(date +%F).dump
```

**No seu computador**, traga o arquivo para FORA do servidor e apague a cópia de lá:

```bash
scp deploy@IP_DO_VPS:~/backup-AAAA-MM-DD.dump ./
ssh deploy@IP_DO_VPS 'rm ~/backup-AAAA-MM-DD.dump'
```

O backup tem dados pessoais dos clientes (nome, e-mail, telefone, endereço): guarde num lugar protegido e não mande
por chat. Para restaurar (num banco vazio):
`sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec -T db pg_restore -U aquarilandia -d aquarilandia --clean --if-exists < backup-AAAA-MM-DD.dump`.

---

## 10. Rotação de credenciais existentes

Esta operação é feita no ambiente que usa a credencial. A correção do código não troca senhas do PostgreSQL nem
segredos cadastrados na AbacatePay. Nunca copie o `.env` de desenvolvimento para produção.

### Senha do PostgreSQL

Para uma instalação nova, gere a senha exclusiva antes da primeira subida (seção 3). Para banco existente:

1. Tenha backup protegido (seção 9) e programe uma janela curta para atualizar banco e app juntos.
2. Abra o psql interativo no servidor. O exemplo usa usuário/banco `aquarilandia`; ajuste se a instalação usa outros:
   ```bash
   sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec db psql -U aquarilandia -d aquarilandia
   ```
3. Dentro do psql, execute `\password aquarilandia` e informe a senha nova nos dois prompts ocultos. Use esse comando
   em vez de colocar a senha em `ALTER ROLE ... PASSWORD '...'`, argumentos de processo ou histórico do shell.
   Saia com `\q`.
4. Atualize `DB_PASSWORD` e a senha dentro de `DATABASE_URL` no `.env.producao` privado. Uma senha aleatória em
   hexadecimal evita caracteres que precisariam de codificação na URL. Mantenha as duas cópias iguais.
5. Recrie a app para descartar conexões antigas e usar a configuração nova:
   ```bash
   sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --no-deps --force-recreate app
   curl -fsS https://SEU_DOMINIO/api/health
   ```
   Só conclua a operação quando o health indicar `banco: ok`. Se a app não conectar, confira usuário/banco e a
   correspondência da senha configurada, sem imprimir a URL. Não use `down -v` ou reset para trocar senha.

Editar apenas `DB_PASSWORD` no Compose não altera a senha de um volume existente. No desenvolvimento, o mesmo
princípio vale com `.env` e `docker-compose.yml`; coordene a mudança com quem usa aquele banco.

### Segredo do webhook e outras chaves

- Se o segredo do webhook apareceu em logs, prepare um novo segredo aleatório de pelo menos 32 caracteres.
  Em janela controlada, coordene a substituição do webhook na AbacatePay com a atualização de
  `GATEWAY_WEBHOOK_SECRET` e a recriação da app. O segredo precisa coincidir nos dois lados; a API aceita um só.
  Confira os pagamentos pendentes ao final da janela para recuperar eventos que possam ter sido recusados durante
  a troca. Valide uma notificação de teste antes de encerrar a manutenção.
- Restrinja o acesso às cópias antigas dos logs que contêm o segredo. A correção protege registros novos; não limpa
  arquivos já exportados. Se links de recuperação foram expostos, invalide os tokens pendentes no ambiente afetado
  em uma operação administrativa planejada.
- Chaves de API da AbacatePay/Resend devem ser substituídas e revogadas no respectivo provedor se houver exposição.
  Não é necessário trocar essas chaves apenas porque o filtro de logs foi corrigido: este achado envolve o segredo
  do webhook e os tokens em URLs.

### Validação local do filtro de logs

Com o executável do Caddy da versão usada no deploy, de dentro de `backend/`:

```bash
CADDY_BIN=/caminho/para/caddy node --test testes/homologacao/logs-caddy.test.mjs
```

O teste adapta o `Caddyfile` real para HTTP local, substitui somente o upstream por um servidor de fixture e usa
diretórios temporários. Verifica respostas 200/500, encaminhamento de headers e ausência dos segredos fictícios
nos logs. Não acessa banco, gateway ou configuração de um Caddy em execução.

## Avaliações persistidas — atualização de 09/12/2026

Antes de subir a aplicação com avaliações, aplicar `db/init/37_avaliacoes.sql` no banco
existente. A migração é aditiva, transacional e reaplicável, com lock timeout de 5 segundos.
Não altera pedidos, pagamentos ou saldos. Fazer o backup local antes da migração.

Na VPS, a partir de `~/Aquarilandia/backend` (sem imprimir variáveis ou credenciais):

```bash
sudo /usr/local/sbin/aquarilandia-backup
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml exec -T db psql -U aquarilandia -d aquarilandia -v ON_ERROR_STOP=1 < db/init/37_avaliacoes.sql
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build --no-deps app
```

A dona acessa **Admin → Avaliações**. O feedback do site é privado; somente a criação é
pública e limitada por IP. A listagem privada mostra as últimas 100 respostas. Não coletar
segredos ou dados de pagamento nos comentários. Os lembretes do convite ficam no navegador.
Avaliações antigas do protótipo não são importadas do armazenamento local.

Avaliações de produtos exigem sessão e compra entregue do produto. Cada conta pode avaliar
cada produto uma vez. O envio começa pendente, independentemente de campos extras do cliente.
A dona publica ou oculta no painel. A leitura pública mostra somente avaliações aprovadas,
sem e-mail ou identificador do comprador. A consulta da própria avaliação é autenticada.
Anonimizar a conta oculta e limpa seus comentários/nome, mediante gatilho da migração.

As recomendações de montagem continuam estimativas e exibem orientação para confirmação
com a equipe. A mudança não constitui validação técnica das regras de aquarismo pela loja.

### Melhor Envio — cotação nacional (10/12/2026)

Integração opcional por token privado com `shipping-calculate` e `shipping-companies`.
Não compra, gera ou imprime etiquetas nem usa saldo da conta. A emissão é manual no painel
do Melhor Envio; o frete cobrado no site não representa uma etiqueta comprada.

No `.env.producao`, cadastrar sem imprimir o arquivo ou incluir o token no Git:

```dotenv
MELHOR_ENVIO_ATIVO=false
MELHOR_ENVIO_TOKEN="TOKEN_PRIVADO_DA_CONTA"
MELHOR_ENVIO_CEP_ORIGEM=36305146
MELHOR_ENVIO_EMAIL_CONTATO=contato-tecnico@example.com
MELHOR_ENVIO_AMBIENTE=producao
```

Origem confirmada: Matosinhos, Av. Josué de Queiroz, 518. Usar o contato técnico autorizado.
O exemplo acima é ilustrativo: substituir token e contato no servidor. Manter permissão 600.
Somente trocar a flag para `true` quando os dados estiverem completos. Depois de alterar o
ambiente, recriar a app (um simples restart não atualiza as variáveis):

```bash
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml config --quiet
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml up -d --build --no-deps app
sudo docker compose --env-file .env.producao -f docker-compose.prod.yml ps
```

Não há migração nova para o frete: usa o JSON do serviço de entrega existente. Se ainda não
aplicada, a migração 37 de avaliações acima continua necessária para publicar a versão atual.

Cada produto elegível precisa de peso e dimensões da embalagem individual, prazo de preparação
e autorização de envio convencional em **Admin → Produtos → Embalagem e envio**. Não inventar
medidas para liberar vendas. Peixes não são enviados para outras cidades. Pedidos com produto
restrito ou sem dados não são parcialmente cotados. A retirada e a entrega local mantêm suas regras.

A API recebe CEPs, produtos, quantidades, valor declarado e embalagem. Não recebe nome,
CPF, endereço completo ou dados de cartão para a cotação. Preço e prazo vêm dos campos
`custom_price`/`custom_delivery_time`, considerando o maior prazo retornado e adicionando a
preparação. Timeout ou resposta inválida não produz tarifa fictícia. Cotações são reaproveitadas
por até 60 segundos e conferidas contra preço, quantidade, destino e embalagem no fechamento.
A consulta externa acontece antes de abrir a transação que reserva o estoque.

O pedido conserva modalidade, transportadora e volumes retornados, visíveis no detalhe do
administrador. Conferir esses volumes com a embalagem real antes de comprar a etiqueta no
painel; ao postar, informar o código de rastreamento no pedido.

Homologação local: testes de contrato HTTP com respostas fictícias, bloqueio de itens restritos,
falha sem vazamento de segredo e testes com PostgreSQL descartável de cotação, recálculo,
persistência e mudança concorrente da embalagem. Credencial real e disponibilidade das
transportadoras ainda precisam ser verificadas na VPS com uma cotação de produto real,
incluindo carrinho com mais de um item. Não considerar o envio nacional liberado só pelo build.

Referência: https://docs.melhorenvio.com.br/reference/calculo-de-fretes-por-produtos

Transportadoras escolhidas pela loja: **Jadlog e Correios**. O backend filtra a resposta
do Melhor Envio antes de devolver as opções para carrinho e checkout. Modalidades das
demais transportadoras não podem ser escolhidas em novos pedidos, mesmo por ID enviado
manualmente. Dentro dessas duas empresas, continuam valendo cobertura, embalagem e
disponibilidade retornadas pela API; se nenhuma opção for válida, a entrega nacional
fica indisponível. A tabela de entrega local e a retirada mantêm suas regras.
Recriar a app após publicar o código também elimina cotações anteriores do cache em memória.
