#!/usr/bin/env bash
# Ships the committed tree (HEAD) to the server and restarts the stack.
#   infra/deploy.sh                 # deploys HEAD to deploy@$KENDLI_HOST
# The server keeps its own secrets in /srv/kendli/src/infra/.env and seaweedfs-s3.json; they are carried forward.
set -euo pipefail

HOST="${KENDLI_HOST:-201.58.231.39}"
KEY="${KENDLI_SSH_KEY:-$HOME/.ssh/kendli_vps}"
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
REV="$(git -C "$ROOT" rev-parse --short HEAD)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -z "${KENDLI_ALLOW_DIRTY:-}" ] && [ -n "$(git -C "$ROOT" status --porcelain -- apps packages infra)" ]; then
  echo "Uncommitted changes in apps/packages/infra — commit first (only HEAD is deployed; KENDLI_ALLOW_DIRTY=1 deploys HEAD anyway)." >&2
  exit 1
fi

echo "→ packing $REV"
git -C "$ROOT" archive --format=tar.gz -o "$TMP/src.tgz" HEAD -- apps/api apps/web packages infra package.json package-lock.json .dockerignore
scp -i "$KEY" -q "$TMP/src.tgz" "deploy@$HOST:/srv/kendli/src.tgz"

echo "→ building and starting on $HOST"
ssh -i "$KEY" "deploy@$HOST" TAG="$REV" 'bash -s' <<'REMOTE'
set -euo pipefail
cd /srv/kendli
rm -rf src.new && mkdir src.new && tar -xzf src.tgz -C src.new
cp src/infra/.env src/infra/seaweedfs-s3.json src.new/infra/
rm -rf src.old && mv src src.old && mv src.new src
cd src/infra
export TAG
docker compose -f docker-compose.prod.yml --env-file .env build --pull api web
docker compose -f docker-compose.prod.yml --env-file .env up -d --remove-orphans
# Caddy bind-mounts the Caddyfile by inode; after the directory swap it must be recreated to see the new file.
docker compose -f docker-compose.prod.yml --env-file .env up -d --force-recreate --no-deps caddy
for i in $(seq 1 30); do
  if curl -fsS http://localhost/api/health >/dev/null 2>&1; then echo "health ok ($TAG)"; break; fi
  sleep 2
  [ "$i" = 30 ] && { echo "API did not become healthy" >&2; docker compose -f docker-compose.prod.yml logs --tail 50 api; exit 1; }
done
docker image prune -f >/dev/null
REMOTE
echo "✓ deployed $REV"
