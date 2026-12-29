#!/usr/bin/env bash
# Ships the committed tree (HEAD) to the server and restarts the stack.
#   infra/deploy.sh                 # deploys HEAD to deploy@$SIFTE_HOST
# The new version is built and the database migrated while the old one still serves. If it does not become healthy, the
# previous images and source come back; the database schema does not, so migrations must suit the previous version too.
# The server keeps its own secrets in /srv/sifte/src/infra/.env and seaweedfs-s3.json; they are carried forward.
set -euo pipefail

HOST="${SIFTE_HOST:-201.58.231.39}"
KEY="${SIFTE_SSH_KEY:-$HOME/.ssh/sifte_vps}"
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
REV="$(git -C "$ROOT" rev-parse --short HEAD)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -z "${SIFTE_ALLOW_DIRTY:-}" ] && [ -n "$(git -C "$ROOT" status --porcelain -- apps packages infra)" ]; then
  echo "Uncommitted changes in apps/packages/infra — commit first (only HEAD is deployed; SIFTE_ALLOW_DIRTY=1 deploys HEAD anyway)." >&2
  exit 1
fi

echo "→ packing $REV"
git -C "$ROOT" archive --format=tar.gz -o "$TMP/src.tgz" HEAD -- apps/api apps/web packages infra package.json package-lock.json .dockerignore
scp -i "$KEY" -q "$TMP/src.tgz" "deploy@$HOST:/srv/sifte/src.tgz"

echo "→ building and starting on $HOST"
ssh -i "$KEY" "deploy@$HOST" TAG="$REV" 'bash -s' <<'REMOTE'
set -euo pipefail
export TAG

C() { docker compose -f docker-compose.prod.yml --env-file .env "$@"; }

running() { docker ps -aq --filter label=com.docker.compose.project=sifte --filter "label=com.docker.compose.service=$1" | head -n 1; }

# Asked inside the containers: once the domain is on, Caddy answers http://localhost with a redirect.
healthy() {
  for _ in $(seq 1 45); do
    if C exec -T api wget -qO /dev/null http://127.0.0.1:3000/api/health >/dev/null 2>&1 &&
       C exec -T web wget -qO /dev/null http://127.0.0.1:3000/robots.txt >/dev/null 2>&1 &&
       C exec -T caddy true >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}

# Caddy bind-mounts the Caddyfile by inode; after a directory swap it must be recreated to see the new file.
start() { C up -d --remove-orphans && C up -d --force-recreate --no-deps caddy && healthy; }

roll_back() {
  # errexit is off inside a condition, so every step is chained.
  cd /srv/sifte && rm -rf src.failed && mv src src.failed && mv src.old src && cd src/infra || return 1
  # --no-deps: the old migrate job must not run. The database keeps the new schema.
  TAG=rollback C up -d --no-deps api web && TAG=rollback C up -d --force-recreate --no-deps caddy && healthy
}

# Until the switch the running version is not touched, so any error simply ends the script there.
SWITCHED=
trap '[ -n "$SWITCHED" ] || echo "DEPLOY STOPPED ($TAG): the running version was not changed" >&2' EXIT

deploy() {
  cd /srv/sifte
  rm -rf src.new
  mkdir src.new
  tar -xzf src.tgz -C src.new
  cp src/infra/.env src/infra/seaweedfs-s3.json src.new/infra/
  cd src.new/infra

  # Remember the images in use under a name of their own: the build may reuse the tag, the cleanup removes old tags.
  local api web dump=
  api="$(running api)"
  web="$(running web)"
  if [ -n "$api" ] && [ -n "$web" ]; then
    docker tag "$(docker inspect -f '{{.Image}}' "$api")" sifte/api:rollback
    docker tag "$(docker inspect -f '{{.Image}}' "$web")" sifte/web:rollback
  fi

  # The api image is built by the migrate service, which shares it.
  C build --pull migrate web
  C run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile

  if [ -n "$api" ]; then
    mkdir -p -m 700 /srv/sifte/predeploy
    dump="/srv/sifte/predeploy/$(date +%Y-%m-%d_%H%M%S)_before_$TAG.dump"
    (umask 077; C exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$dump.partial")
    mv "$dump.partial" "$dump"
  else
    C up -d --wait postgres
  fi
  # A failed migration changes nothing (one transaction) and stops here, with the old containers still serving.
  C run --rm --no-deps migrate

  SWITCHED=1
  cd /srv/sifte
  rm -rf src.old
  mv src src.old
  mv src.new src
  cd src/infra
  if ! start; then
    echo "DEPLOY FAILED: $TAG did not become healthy" >&2
    C ps -a >&2 || true
    C logs --tail 50 migrate api web caddy >&2 || true
    if [ -z "$api" ] || [ -z "$web" ]; then
      echo "There is no previous version to go back to" >&2
    elif roll_back; then
      echo "ROLLED BACK: the previous version is running; the failed source is in src.failed, the dump is $dump" >&2
    else
      echo "ROLLBACK FAILED TOO: THE SITE IS PROBABLY DOWN. Check the database and Redis first; the dump is $dump" >&2
    fi
    exit 1
  fi
  echo "health ok ($TAG)"

  # Keep this version and the one before it.
  for image in sifte/api sifte/web; do
    docker image ls --format '{{.Repository}}:{{.Tag}}' "$image" | grep -vxF -e "$image:$TAG" -e "$image:rollback" | xargs -r docker image rm >/dev/null || true
  done
  docker image prune -f >/dev/null || true
  docker builder prune -f --filter until=168h >/dev/null || true
}
# bash reads this script from stdin and docker would swallow the rest of it, hence one function and </dev/null.
deploy </dev/null
REMOTE
echo "✓ deployed $REV"
