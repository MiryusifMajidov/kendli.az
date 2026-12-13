# Bərpa (restore)

Verilənlər bazasını ehtiyat nüsxədən bərpa etmək:

```bash
cd /srv/kendli/src/infra
docker compose -f docker-compose.prod.yml --env-file .env stop api web
docker compose -f docker-compose.prod.yml --env-file .env exec -T postgres \
  sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < /srv/kendli/backups/db/kendli_YYYY-MM-DD_HHMM.dump
docker compose -f docker-compose.prod.yml --env-file .env start api web
```

Kənar nüsxədən (restic): `restic snapshots`, sonra `restic restore <id> --target /tmp/restore`.
