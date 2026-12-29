# Bərpa (restore)

Nüsxədə **yoxdur**, serverdən kənarda (parol menecerində) saxlanılmalıdır: `infra/.env`, `infra/seaweedfs-s3.json`,
`/srv/sifte/backup.env` (restic parolu ilə). Restic parolu olmadan kənar nüsxə açılmır.

Hazırlıq. Server itibsə, əvvəl `infra/launch.md` üzrə yenisini qurun (saxladığınız `.env` və `seaweedfs-s3.json` ilə),
sonra buradan davam edin.

```bash
cd /srv/sifte/src/infra
C="docker compose -f docker-compose.prod.yml --env-file .env"
# İşləyən versiya; boşdursa, davam etməyin
export TAG="$(docker inspect -f '{{.Config.Image}}' "$($C ps -aq api)" | cut -d: -f2)"; echo "$TAG"
```

## Verilənlər bazası

Nüsxə boş bazaya yazılır. `pg_restore --clean` işlətməyin: nüsxədən sonra yaranan cədvəllər qalır və növbəti miqrasiya
"already exists" xətası ilə dayanır.

```bash
DUMP=/srv/sifte/backups/db/sifte_YYYY-MM-DD_HHMM.dump
ls -l "$DUMP"
$C stop api web
# İndiki vəziyyət, hər ehtimala qarşı
(umask 077; $C exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > ~/before-restore.dump)
$C exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
$C exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error' < "$DUMP"
$C run --rm --no-deps migrate          # nüsxədən sonrakı miqrasiyalar
$C up -d --no-deps api web
$C exec -T api wget -qO- http://127.0.0.1:3000/api/health
```

Hər şey işləyəndən sonra `~/before-restore.dump` faylını silin: içində şəxsi məlumat var.

## Şəkillər və səsli mesajlar

Kənar nüsxədən (restic), root kimi. Baza nüsxələri də oradadır: `/tmp/restore/srv/sifte/backups/db`.

```bash
set -a; . /srv/sifte/backup.env; set +a
restic snapshots
restic restore <id> --target /tmp/restore
cd /srv/sifte/src/infra
C="docker compose -f docker-compose.prod.yml --env-file .env"
MEDIA="$(docker volume inspect -f '{{.Mountpoint}}' sifte_storage_data)"
$C stop storage
mv "$MEDIA" "$MEDIA.before"            # köhnə fayllar yoxlamadan sonra silinir
cp -a "/tmp/restore$MEDIA" "$MEDIA"
$C start storage
```

Saytda köhnə elanın şəklini açın. Sonra `/tmp/restore` və `$MEDIA.before` qovluqlarını silin.

## Məşq

Bu addımlar hələ real nüsxə ilə yoxlanılmayıb. Bir dəfə ehtiyat bazada sınayın: `createdb` ilə `sifte_test` yaradın, son
nüsxəni `pg_restore -d sifte_test --exit-on-error` ilə ora yazın, cədvəlləri yoxlayın və `dropdb sifte_test` edin.
