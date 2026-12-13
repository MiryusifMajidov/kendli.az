#!/usr/bin/env bash
# Daily backup, run on the server by kendli-backup.timer.
#  1. PostgreSQL: pg_dump (custom format) into /srv/kendli/backups/db, 14 days kept.
#  2. Off-site copy: if /srv/kendli/backup.env defines a restic repository (RESTIC_REPOSITORY, RESTIC_PASSWORD
#     and the provider's keys), the dumps and the media volume are pushed there and pruned (7 daily, 4 weekly, 6 monthly).
#     Without it, backups stay on this server only — that does NOT protect against losing the server.
set -euo pipefail
umask 077   # dumps contain phone numbers and messages: owner-only

BASE=/srv/kendli/backups
COMPOSE="docker compose -f /srv/kendli/src/infra/docker-compose.prod.yml --env-file /srv/kendli/src/infra/.env"
STAMP="$(date +%Y-%m-%d_%H%M)"
mkdir -p "$BASE/db"

$COMPOSE exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$BASE/db/kendli_$STAMP.dump.partial"
mv "$BASE/db/kendli_$STAMP.dump.partial" "$BASE/db/kendli_$STAMP.dump"
find "$BASE/db" -name 'kendli_*.dump' -mtime +14 -delete
echo "db dump: $(du -h "$BASE/db/kendli_$STAMP.dump" | cut -f1)"

if [ -f /srv/kendli/backup.env ]; then
  set -a; . /srv/kendli/backup.env; set +a
  MEDIA="$(docker volume inspect -f '{{.Mountpoint}}' kendli_storage_data)"
  restic snapshots >/dev/null 2>&1 || restic init
  restic backup --tag kendli "$BASE/db" "$MEDIA"
  restic forget --tag kendli --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
  echo "off-site: ok"
else
  echo "off-site: not configured (/srv/kendli/backup.env missing)"
fi
