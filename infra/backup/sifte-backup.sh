#!/usr/bin/env bash
# Daily backup, run on the server by sifte-backup.timer.
#  1. PostgreSQL: pg_dump (custom format) into /srv/sifte/backups/db, 14 days kept.
#  2. Off-site copy: if /srv/sifte/backup.env defines a restic repository (RESTIC_REPOSITORY, RESTIC_PASSWORD
#     and the provider's keys), the dumps and the media volume are pushed there and pruned (7 daily, 4 weekly, 6 monthly).
#     Without it, backups stay on this server only — that does NOT protect against losing the server.
#  3. If backup.env defines HEALTHCHECK_URL, it is opened after a run without errors. The service behind it
#     (healthchecks.io or similar) writes to the owner when the daily call does not come.
set -euo pipefail
umask 077   # dumps contain phone numbers and messages: owner-only

BASE=/srv/sifte/backups
COMPOSE="docker compose -f /srv/sifte/src/infra/docker-compose.prod.yml --env-file /srv/sifte/src/infra/.env"
STAMP="$(date +%Y-%m-%d_%H%M)"
mkdir -p "$BASE/db"
find "$BASE/db" -name '*.partial' -mtime +1 -delete

$COMPOSE exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BASE/db/sifte_$STAMP.dump.partial"
mv "$BASE/db/sifte_$STAMP.dump.partial" "$BASE/db/sifte_$STAMP.dump"
find "$BASE/db" -name 'sifte_*.dump' -mtime +14 -delete
# Dumps that infra/deploy.sh takes before a migration.
[ ! -d /srv/sifte/predeploy ] || find /srv/sifte/predeploy -name '*.dump*' -mtime +14 -delete
echo "db dump: $(du -h "$BASE/db/sifte_$STAMP.dump" | cut -f1)"

if [ -f /srv/sifte/backup.env ]; then
  set -a; . /srv/sifte/backup.env; set +a
fi
if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  MEDIA="$(docker volume inspect -f '{{.Mountpoint}}' sifte_storage_data)"
  restic snapshots >/dev/null 2>&1 || restic init
  restic backup --tag sifte "$BASE/db" "$MEDIA"
  restic forget --tag sifte --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
  echo "off-site: ok"
else
  echo "off-site: not configured (no RESTIC_REPOSITORY in /srv/sifte/backup.env)"
fi

[ -z "${HEALTHCHECK_URL:-}" ] || curl -fsS -m 10 --retry 3 "$HEALTHCHECK_URL" >/dev/null || true
