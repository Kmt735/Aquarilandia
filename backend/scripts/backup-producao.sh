#!/usr/bin/env bash
# Executar com sudo na VPS. O destino deve ser copiado por um serviço externo.
set -Eeuo pipefail
umask 077

backend=$(realpath "${1:-/home/deploy/Aquarilandia/backend}")
destino=$(realpath -m "${2:-/home/deploy/backups-aquarilandia/automatico}")
projeto=$(dirname "$backend")
case "$destino" in
  "$projeto"|"$projeto/"*|/tmp|/tmp/*|/var/tmp|/var/tmp/*|/|/home|/root|/var|/etc|/usr)
    echo 'Destino precisa ser persistente e fora do projeto.' >&2
    exit 1 ;;
esac
for arquivo in .env.producao docker-compose.prod.yml Caddyfile; do
  test -f "$backend/$arquivo" || { echo "Arquivo obrigatorio ausente: $arquivo" >&2; exit 1; }
done
test ! -L "$destino" || { echo 'Destino nao pode ser um link simbolico.' >&2; exit 1; }
mkdir -p "$destino"
chmod 700 "$destino"
chown --reference="$backend/.env.producao" "$destino"

exec 9> "$destino/.execucao.lock"
flock -n 9 || { echo 'Outro backup ja esta em execucao.' >&2; exit 75; }

# Arquivos incompletos ficam fora da pasta que o provedor deve copiar.
trabalho=$(mktemp -d "$(dirname "$destino")/.aquarilandia-preparo.XXXXXX")
trap 'rm -rf -- "$trabalho"' EXIT
compose=(docker compose --project-directory "$backend" --env-file "$backend/.env.producao" -f "$backend/docker-compose.prod.yml")

"${compose[@]}" exec -T db sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$trabalho/banco.dump"
"${compose[@]}" exec -T db pg_restore --list < "$trabalho/banco.dump" > /dev/null
"${compose[@]}" exec -T --user 0 app tar -czf - -C /var/lib/aquarilandia/imagens . > "$trabalho/imagens.tar.gz"
tar -tzf "$trabalho/imagens.tar.gz" > /dev/null

cp -- "$backend/.env.producao" "$backend/docker-compose.prod.yml" "$backend/Caddyfile" "$trabalho/"
date -u '+%Y-%m-%dT%H:%M:%SZ' > "$trabalho/CRIADO_EM_UTC.txt"
git -c safe.directory="$projeto" -C "$projeto" rev-parse HEAD > "$trabalho/COMMIT.txt"
(
  cd "$trabalho"
  sha256sum banco.dump imagens.tar.gz .env.producao docker-compose.prod.yml Caddyfile CRIADO_EM_UTC.txt COMMIT.txt > SHA256SUMS
  sha256sum --check SHA256SUMS > /dev/null
)
pacote="$trabalho/pacote.tar.gz"
tar -czf "$pacote" -C "$trabalho" banco.dump imagens.tar.gz .env.producao docker-compose.prod.yml Caddyfile CRIADO_EM_UTC.txt COMMIT.txt SHA256SUMS
tar -tzf "$pacote" > /dev/null
chmod 600 "$pacote"
chown --reference="$backend/.env.producao" "$pacote"
# Uma cópia por dia, além da atual. Hard link não duplica o espaço do mesmo pacote.
# Mantém sete dias locais; a cópia externa continua independente/manual.
historico="$destino/backup-$(date -u '+%Y-%m-%d').tar.gz"
if [[ ! -e "$historico" ]]; then ln -- "$pacote" "$historico"; fi
# Substituicao atomica: uma falha anterior preserva a ultima copia valida.
mv -f -- "$pacote" "$destino/backup-atual.tar.gz"
find "$destino" -maxdepth 1 -type f -name 'backup-????-??-??.tar.gz' -mtime +7 -delete
printf 'Backup local concluido em %s. Copia externa ainda precisa ser confirmada.\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
