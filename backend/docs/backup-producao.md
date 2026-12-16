# Backup de produção

O script `scripts/backup-producao.sh` exporta PostgreSQL, imagens, `.env.producao`, Compose,
Caddyfile, commit e data UTC. Valida o índice do dump, o arquivo de imagens e os checksums.
Não faz alterações no banco nem para a aplicação. O dump é transacional; imagens são copiadas
em seguida, sem uma transação conjunta com o banco. Uma restauração deve conferir as referências
a imagens, principalmente se houve exclusão de fotos durante a cópia.

O pacote contém credenciais e dados pessoais. Pasta com permissão 700, pacote com 600 e dono
igual ao `.env.producao`. Não publicar, enviar por chat, guardar dentro do repositório nem servir pelo site.

## Instalar na VPS

Depois de publicar o código na VPS, dentro de `~/Aquarilandia/backend`, instalar
uma cópia que somente root pode editar:

```bash
sudo install -o root -g root -m 700 scripts/backup-producao.sh /usr/local/sbin/aquarilandia-backup
sudo /usr/local/sbin/aquarilandia-backup
```

Os padrões são `/home/deploy/Aquarilandia/backend` e
`/home/deploy/backups-aquarilandia/automatico`. Outros caminhos podem ser passados como os
dois argumentos. O destino precisa estar fora do projeto. Requer bash, Docker Compose,
Git, GNU coreutils, tar e flock (util-linux).

O arquivo `backup-atual.tar.gz` só substitui a cópia anterior após todas as etapas passarem.
Falhas são retornadas com código diferente de zero. Há uma cópia diária local com retenção
de sete dias, além da atual. A primeira cópia válida do dia é preservada; execuções posteriores
atualizam apenas a cópia atual. A cópia externa continua manual: baixe regularmente para
armazenamento protegido, confira SHA256 e guarde datas diferentes. Monitore o espaço da VPS.

## Agendar

Depois de testar a primeira execução, usar systemd na VPS. Criar
`/etc/systemd/system/aquarilandia-backup.service`, pertencente a root, com permissão 644:

```ini
[Unit]
Description=Backup local da Aquarilandia
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
User=root
UMask=0077
ExecStart=/usr/local/sbin/aquarilandia-backup
TimeoutStartSec=30min
```

Criar `/etc/systemd/system/aquarilandia-backup.timer`, também root e permissão 644:

```ini
[Unit]
Description=Backup diario da Aquarilandia

[Timer]
OnCalendar=*-*-* 03:17:00 America/Sao_Paulo
Persistent=true

[Install]
WantedBy=timers.target
```

O fuso está explícito: 03:17 no horário de Brasília. `Persistent=true` recupera uma execução
perdida enquanto o timer estava desligado. Não configurar cron junto, para evitar duplicação.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now aquarilandia-backup.timer
sudo systemctl start aquarilandia-backup.service
sudo systemctl list-timers aquarilandia-backup.timer --no-pager
sudo systemctl status aquarilandia-backup.service --no-pager
```

Os logs ficam no journal (`sudo journalctl -u aquarilandia-backup.service -n 20 --no-pager`).
Verificar diariamente uma execução recente com sucesso e a cópia no serviço externo;
o timer não configura automaticamente alertas por e-mail para falhas.

## Armazenamento externo e recuperação

A operação adotada é a cópia externa manual: baixar o pacote regularmente para um computador
protegido, manter versões com datas diferentes e comparar SHA256 com o arquivo da VPS.
O pacote contém dados e credenciais; não enviar pelo chat nem guardar em pasta pública.
Registrar quem faz a cópia e com qual frequência. O backup local sozinho não cobre perda da VPS.

Se futuramente houver serviço automático, usar conexão criptografada e credencial própria com
acesso somente aos backups. Não compartilhar a chave SSH pessoal de deploy nem reativar login
root por senha para viabilizar esse serviço.

Confirmar no provedor a primeira cópia concluída, retenção, espaço e possibilidade de baixar
um pacote. O backup da HostGator não exporta PostgreSQL diretamente: deve copiar o pacote gerado.
Fazer ao menos uma restauração a partir de um pacote **baixado do armazenamento externo**.

Extrair em pasta privada e executar `sha256sum --check SHA256SUMS` nessa pasta.
Usar `pg_restore --exit-on-error --no-owner --no-privileges` em banco descartável novo para validar o dump, sem apontar
para o banco real. Conferir também extração de imagens e presença da configuração.
Essas opções permitem testar em um cluster que ainda não possui os papéis da instalação
original. Na recuperação definitiva, conceder novamente os privilégios com o procedimento
de usuário restrito de [entrega-seguranca.md](entrega-seguranca.md).
Conferir commit e migrações antes de recuperar uma instalação. Não executar `down -v`,
`pg_restore --clean` nem substituir o banco em produção como teste de backup.

Backup local e o teste manual inicial de restauração são etapas úteis, mas não comprovam
que a rotina externa está funcionando. Manter essa pendência explícita até a verificação.
