# First launch on sifte.az

The new stack is called `sifte` and starts with an empty database. The old test stack (Compose project `kendli` in
`/srv/kendli`) holds only demo listings and sessions opened with the shared code 1234, so nothing is copied from it.

Done on 2026-12-23, except steps 6, 7 and the off-site copy in step 8.

1. **DNS.** Hosted on Cloudflare (free plan); online.az only holds the name servers. A records `sifte.az` and
   `www.sifte.az` point at the server, "DNS only", so that Caddy can fetch its own certificates. Wait until both resolve.
2. **Google.** Google Cloud project `sifte-518614`, sign-in screen published. OAuth client ids:
   - *Web application*, JavaScript origins `https://sifte.az` and `https://www.sifte.az` → `GOOGLE_WEB_CLIENT_ID`.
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
5. **Deploy** from this repository: `SIFTE_SSH_KEY=~/.ssh/<key> infra/deploy.sh`.
6. **Check photos.** The API creates the bucket `sifte-media` at startup. Post a listing with a photo and open it.
7. **Staff.** Sign in once with Google, then give that account its role:
   ```sql
   update users set role = 'admin' where id = (select user_id from user_identities where email = '...');
   ```
8. **Backups.** Install `infra/backup/sifte-backup.service` and `.timer`, disable the old `kendli-backup.timer`, and set
   up `/srv/sifte/backup.env` so copies leave the server.
