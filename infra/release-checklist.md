# Bu buraxılış üçün addımlar

Sıra ilə edin. Serverdə qovluq: `/srv/sifte/src/infra`. Ətraflı izah: `infra/launch.md`, `docs/store/README.md`.

## 1. Deploydan əvvəl

- [ ] Serverdə `.env`: `APP_ENV=production`. `OTP_FIXED_CODE` olmasın (və ya `off`), `PAYMENT_PROVIDER` `test` olmasın,
  `GOOGLE_WEB_CLIENT_ID` dolu olsun: bunlardan biri səhvdirsə, API açılmır və deploy köhnə versiyaya qayıdır.
- [ ] `.env`: `CONTACT_EMAIL=` işləyən poçt. Məxfilik və hesab silmə səhifələrində görünür; boşdursa, bölmə gizlənir.
- [ ] `.env`: `SITE_ADDRESS="sifte.az, www.sifte.az"`, `PUBLIC_WEB_URL=https://sifte.az`.
- [ ] `seaweedfs-s3.json`: `sifte-api` girişinin `actions` siyahısında `List` olsun (nümunə: `infra/seaweedfs-s3.dev.json`).
  Gecə təmizliyi faylları siyahı ilə tapır. `anonymous` girişinə `List` **verməyin**.
- [ ] Storage versiyası: `launch.md`, "Storage version" üzrə serverdəki digest-i oxuyun, hər iki Compose faylına yazın, commit edin.

## 2. Deploy

Öz kompüterinizdə (Git Bash), buraxılacaq commit-də. Yalnız commit olunanlar göndərilir:

```sh
SIFTE_SSH_KEY=~/.ssh/<açar> infra/deploy.sh
```

Sonda `✓ deployed` yazılmalıdır. `ROLLED BACK` köhnə versiyanın işlədiyini bildirir. Digest yazmadınızsa, amma
`seaweedfs-s3.json` dəyişibsə, serverdə: `docker compose -f docker-compose.prod.yml --env-file .env restart storage`.

## 3. Dərhal yoxlayın

- [ ] `curl -si https://sifte.az/media/sifte-media/private/verification/a/b.webp` → 404, cavabın içi **boş**. XML görünürsə, dayanın:
  sorğu storage-ə çatır.
- [ ] Saytda elan şəkli açılır, yeni şəkil yüklənir.
- [ ] `curl -sI https://sifte.az/media/sifte-media/listings/0/0/400.webp` → xəta, içində `max-age=31536000` **yoxdur**.
- [ ] `curl -sI https://www.sifte.az/elanlar` → 308, `location: https://sifte.az/elanlar`.
- [ ] `curl -s https://sifte.az/api/health` → `"status":"ok"`.
- [ ] Saytda Google ilə çıxıb yenidən girin; `/mexfilik` səhifəsində poçt görünür.

- [ ] Köhnə versiya keçid anına qədər zəng və WhatsApp kliklərini köhnə üsulla yazır. Deploy uğurlu bitəndən sonra təmizləməni bir dəfə də
  işə salın (təkrarı zərərsizdir, sayğaclar dəyişmir). Serverdə, `/srv/sifte/src/infra` qovluğunda:

  ```sh
  docker compose -f docker-compose.prod.yml --env-file .env exec -T postgres \
    sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ../apps/api/drizzle/0013_scrub_click_hashes.sql
  ```

## 4. İlk gecə təmizliyi (Bakı vaxtı ilə 03:00)

Şəxsiyyət vəsiqəsi və selfi şəkilləri (`private/verification/`) storage-dən **geri qaytarılmadan** silinir:

- 30 gündən çox əvvəl qərar verilmiş müraciətlərin şəkilləri;
- 24 saatdan köhnə olub heç bir müraciətə bağlanmayan şəkillər.

Gözləyən və son 30 gündə qərar verilmiş müraciətlərin şəkilləri qalır. Elan şəkillərinə toxunulmur. İlk dəfə yığılıb qalanların
hamısı silinir; köhnə şəkil sizə lazımdırsa, bunu deploydan əvvəl həll edin. Səhər yoxlayın:
`docker logs --since 24h sifte-api-1 2>&1 | grep -i "verification image"`. `Deleted N` normaldır, sətir yoxdursa, silinəsi şəkil
olmayıb; `purge failed` varsa, əvvəlcə `List` icazəsinə baxın.

## 5. Push və linklər (Android)

- [ ] Play Console → Data safety: *Device or other IDs* əlavə edin (push açılmazdan əvvəl).
- [ ] Firebase: `docs/store/README.md`, "Android bildirişləri". Dörd `FCM_...` dəyəri `.env` faylına. Xidmət açarı gizlidir, git-ə düşməsin.
- [ ] Play Console → App signing: SHA-256 izləri `.env` faylına, `ANDROID_CERT_SHA256=...`.
- [ ] Konteynerləri yenidən yaradın (`<tag>` `docker ps` cavabındadır):
  `TAG=<tag> docker compose -f docker-compose.prod.yml --env-file .env up -d --no-deps api web`
- [ ] `https://sifte.az/api/config`: `push` `null` deyil. `https://sifte.az/.well-known/assetlinks.json`: izlər görünür.

## 6. Yeni yığımlar

Tətbiqin yeni yığımını yalnız API deploy olunandan sonra buraxın: vahid qiymətinə görə sıralama və "Bütün cihazlardan çıxış" yeni API tələb edir.

- [ ] Android: `apps/android/app/build.gradle.kts` faylında `versionCode` artırın (indi 1), `./gradlew bundleRelease`, Play Console-a yükləyin.
- [ ] iPhone: Codemagic → `ios-release`. Yığım nömrəsi özü artır. App Store Connect-də yeni yığımı seçin və özünüz göndərin.
- [ ] Hər iki tətbiqdə giriş, şəkil və mesajı yoxlayın. Android-də push və elan linkini də; iPhone-da push hələ yoxdur.
