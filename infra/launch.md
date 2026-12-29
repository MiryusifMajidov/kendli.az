# First launch on sifte.az

The new stack is called `sifte` and starts with an empty database. The old test stack (Compose project `kendli` in
`/srv/kendli`) holds only demo listings and sessions opened with the shared code 1234, so nothing is copied from it.

Done on 2026-12-23, except steps 6, 7 and the off-site copy in step 8.

1. **DNS.** Hosted on Cloudflare (free plan); online.az only holds the name servers. A records `sifte.az` and
   `www.sifte.az` point at the server, "DNS only", so that Caddy can fetch its own certificates. Wait until both resolve.
2. **Google.** Google Cloud project `sifte-518614`, sign-in screen published. OAuth client ids:
   - *Web application*, JavaScript origins `https://sifte.az` and `https://www.sifte.az` → `GOOGLE_WEB_CLIENT_ID`.
     Caddy redirects www to `https://sifte.az`, so sign-in only ever runs there.
   - *iOS*, bundle `az.sifte.app` → `GOOGLE_IOS_CLIENT_ID`.
   - *Android*, package `az.sifte.app`, one for the upload key and one for Play App Signing (SHA-1). These ids are not
     configured anywhere; they only need to exist. Debug builds (`az.sifte.app.debug`) and localhost have none yet.
3. **Prepare the server** as the deploy user:
   ```sh
   sudo mkdir -p /srv/sifte/src/infra && sudo chown -R deploy:deploy /srv/sifte
   # copy infra/.env.example to /srv/sifte/src/infra/.env and fill it in:
   #   APP_ENV=production, SITE_ADDRESS="sifte.az, www.sifte.az", PUBLIC_WEB_URL=https://sifte.az,
   #   GOOGLE_WEB_CLIENT_ID, new random passwords and JWT_SECRET
   # copy infra/seaweedfs-s3.dev.json to /srv/sifte/src/infra/seaweedfs-s3.json with the same new S3 keys
   ```
4. **Stop the old stack**, keeping its volumes until the new one is proven:
   ```sh
   cd /srv/kendli/src/infra && docker compose -p kendli -f docker-compose.prod.yml --env-file .env down
   ```
5. **Deploy** from this repository: `SIFTE_SSH_KEY=~/.ssh/<key> infra/deploy.sh`. See "What a deploy does" below.
6. **Check photos.** The API creates the bucket `sifte-media` at startup. Post a listing with a photo and open it.
7. **Staff.** Sign in once with Google, then give that account its role:
   ```sql
   update users set role = 'admin' where id = (select user_id from user_identities where email = '...');
   ```
8. **Backups.** Install `infra/backup/sifte-backup.service` and `.timer`, disable the old `kendli-backup.timer`, and set
   up `/srv/sifte/backup.env` so copies leave the server.
9. **Alerts.** Both need an account in an outside service, because a server that is down cannot report itself:
   - a daily check (healthchecks.io or similar): put its address into `/srv/sifte/backup.env` as `HEALTHCHECK_URL=...`.
     The backup opens it after a run without errors; the service writes when a day passes without it. This works before
     the off-site copy is set up too, so it does not prove that copies leave the server;
   - an uptime monitor on `https://sifte.az/api/health`: 200 is fine, 503 means the database or Redis is down.

## What a deploy does

The new images are built, the Caddyfile is checked, the database is dumped to `/srv/sifte/predeploy` and migrated, all
while the old version serves. An error up to here changes nothing for visitors. Then the containers are switched. If the
API or the web app is not healthy within about two minutes, the previous images (tag `rollback`) and source come back
and the script ends with an error; the failed source stays in `/srv/sifte/src.failed`.

The schema is not rolled back, so a migration must also suit the version before it: add columns first, remove old ones
in a later release. After a rollback the running tag is `rollback`; use it when running Compose by hand:
`TAG=rollback docker compose -f docker-compose.prod.yml --env-file .env ...`.

After changing only `.env`, recreate the containers with the tag that is running (`docker ps` shows it):
`TAG=<tag> docker compose -f docker-compose.prod.yml --env-file .env up -d --no-deps api web`.

After a deploy that touched the Caddyfile, check that private files stay closed. Upload nothing real: take any key shape,
`curl -si https://sifte.az/media/sifte-media/private/verification/a/b.webp`. The answer must be 404 with an **empty** body;
an XML body means that the request reached the storage. A listing photo must still open.

The one-time steps of the current release are in `infra/release-checklist.md`.

## Storage version

Both Compose files still say `chrislusf/seaweedfs:latest`. The running server keeps the image it has, but a new server or
a manual pull would get another version on the existing data. Pin the version that is running now, not a guessed one:

1. On the server, read the version and the digest:
   ```sh
   docker exec "$(docker ps -q --filter label=com.docker.compose.project=sifte --filter label=com.docker.compose.service=storage)" weed version
   docker image inspect -f '{{index .RepoDigests 0}}' chrislusf/seaweedfs:latest
   ```
   If `docker ps` shows a bare image id for the storage container, `latest` was pulled again after it started. Then use that
   id in the second command instead of the name.
2. In `docker-compose.prod.yml` and `docker-compose.dev.yml` replace the image with the printed
   `chrislusf/seaweedfs@sha256:...` and write the version next to it in a comment.
3. Deploy. The storage container is recreated once from the same image. Open a listing photo afterwards.
4. Later upgrades: take a backup, change the digest in one commit, deploy, open an old and a new photo.
