# Mağazalara yerləşdirmə

Google Play üçün mətnlər, formaların cavabları və imza açarı. App Store hissəsi sondadır.

## İmza açarı (bir dəfə)

Açarı **siz** yaradırsınız, parolu heç kimə vermirsiniz. Açar və parol itməsin: ehtiyat nüsxəsini kənarda saxlayın.

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore "$HOME\sifte-upload.jks" -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

`C:\Users\<ad>\.gradle\gradle.properties` faylına yazın (bu fayl git-də deyil):

```properties
sifte.upload.storeFile=C:/Users/<ad>/sifte-upload.jks
sifte.upload.storePassword=...
sifte.upload.keyAlias=upload
sifte.upload.keyPassword=...
```

Yığmaq: `apps/android` qovluğunda `./gradlew bundleRelease`. Fayl: `app/build/outputs/bundle/release/app-release.aab`.
Hər yeni yükləmədə `versionCode` artırılmalıdır.

Google girişinin işləməsi üçün Google Cloud-da Android client-ə iki SHA-1 lazımdır: yükləmə açarının və Play-in
(Play Console → App integrity → App signing).

## Google Play: mətnlər

**Ad (30 işarəyə qədər):** `siftə.az: kənd elanları`

**Qısa təsvir (80 işarəyə qədər):** `Torpaq, texnika, məhsul, heyvan və xidmət elanları. Yerləşdirmək pulsuzdur.`

**Tam təsvir:**

> siftə.az kənd təsərrüfatı elanları üçün sadə tətbiqdir.
>
> • Torpaq: əkin sahəsi, bağ, otlaq. Satış və icarə. Sahənin sərhədini xəritədə çəkin, sotunu tətbiq hesablasın.
> • Texnika: traktor, kombayn, kotan. Satış, saatlıq və günlük icarə.
> • Bazar: meyvə, tərəvəz, taxıl, bal və heyvanlar.
> • Xidmətlər: şum, biçin, istixana quraşdırılması, baytar.
>
> Elan 4 addımda hazırdır. 1 sotun, 1 kiloqramın və ya 1 saatın qiymətini tətbiq özü hesablayır.
> Satıcı ilə birbaşa yazışın, səsli mesaj göndərin. Şübhəli elandan bir toxunuşla şikayət edin.
>
> Elan yerləşdirmək, baxmaq və yazışmaq pulsuzdur.

**Rusca ad:** `siftə.az: сельские объявления`

**Rusca qısa təsvir:** `Земля, техника, урожай, скот и услуги. Подать объявление можно бесплатно.`

**Rusca tam təsvir:**

> siftə.az — простое приложение сельскохозяйственных объявлений.
>
> • Земля: пашня, сад, пастбище. Продажа и аренда. Обведите участок на карте, площадь посчитает приложение.
> • Техника: трактор, комбайн, плуг. Продажа, аренда по часам и по дням.
> • Базар: фрукты, овощи, зерно, мёд и животные.
> • Услуги: вспашка, уборка урожая, установка теплиц, ветеринар.
>
> Объявление готово за 4 шага. Цену за 1 сот, 1 килограмм или 1 час приложение считает само.
> Пишите продавцу напрямую, отправляйте голосовые сообщения. Пожаловаться можно в одно касание.
>
> Подавать, смотреть объявления и переписываться можно бесплатно.

## Google Play: formalar

| Sual | Cavab |
| --- | --- |
| Kateqoriya | Shopping |
| Privacy policy | `https://sifte.az/mexfilik` |
| Account deletion URL | `https://sifte.az/hesab-silme` |
| Reklam | Yoxdur |
| Tətbiqə giriş | Baxmaq üçün hesab lazım deyil; elan vermək və yazışmaq üçün Google hesabı lazımdır. Yoxlayıcıya bunu yazın |
| İstifadəçi məzmunu | Var: elan, şərh, mesaj. Şikayət, istifadəçini bloklamaq və moderator paneli var |
| Hədəf yaş | 18+ (alqı-satqı elanları, uşaqlar üçün deyil) |

**Data safety.** Toplanır: bəli. Reklam və analitika SDK-sı yoxdur. Ötürülmə şifrələnir (HTTPS): bəli. İstifadəçi
silinməni istəyə bilər: bəli. Hamısının məqsədi *App functionality*:

| Məlumat | Qeyd |
| --- | --- |
| Name, Email address, User IDs | Google girişi; e-poçt başqalarına görünmür. Məqsəd: həm də *Account management* |
| Phone number | İşarələnməyib: nömrə ilə giriş bağlıdır (`PHONE_LOGIN=off`). Açılsa, əlavə edin |
| App interactions, In-app search history | Baxış sayı, bəyənmə, axtarış sayğacı |
| Photos | Elan və profil şəkilləri |
| Other info (şəxsiyyət vəsiqəsi, selfi) | Könüllü, satıcı təsdiqi; 30 gün ərzində silinir. Məqsəd: həm də *Fraud prevention* |
| Voice or sound recordings | Səsli mesaj, könüllü |
| Other in-app messages, Other user-generated content | Yazışma, şərh, elan |
| Approximate və Precise location | Könüllü; elan üçün seçilən nöqtə |

## Yükləməzdən əvvəl

- [ ] `https://sifte.az` işləyir, məxfilik və hesab silmə səhifələri açılır
- [ ] Serverdə `CONTACT_EMAIL` yazılıb və həmin poçt işləyir
- [ ] Google client id-ləri yaradılıb, release versiyada giriş yoxlanılıb
- [ ] Sınaq elanları silinib (`scripts/demo/README.md`)
- [ ] Telefonda ən azı 2 ekran şəkli, 512×512 ikon, 1024×500 örtük şəkli
- [ ] Google qapalı testi: ən azı 12 testçi, 14 gün. Ondan sonra production üçün müraciət edilir

## Vəziyyət (23 dekabr 2026)

**Google Play** — tətbiq yaradılıb (`az.sifte.app`), 1.0.0 daxili test üçün qaralamadır, mağaza səhifəsi qaralamadır.
App content-də məxfilik, reklam, yaş reytinqi, reklam ID-si, dövlət, maliyyə və sağlamlıq formaları saxlanılıb; Data safety
doldurulub, qaralamadır. Qalıb: Sign in details (yoxlayıcı üçün ayrıca sınaq Google hesabı; yoxlayıcılar öz hesablarını
işlədə bilmir), ondan sonra Target audience (18+) və Data safety-ni saxlamaq, testçilər, qapalı test.

**App Store** — `az.sifte.app` qeydə alınıb, "siftə.az: kənd elanları" yaradılıb (Apple ID 6850894694). Mətnlər,
yaş reytinqi (13+), qiymət (pulsuz), ölkə (Azərbaycan) və App Privacy doldurulub. Buraxılış əl ilədir.
Yığım 1.0 (1) 23 dekabrda Codemagic-dən yüklənib (`ios-release`, təxminən 18 dəqiqə çəkir).
Yığım versiyaya bağlanıb, 4 ekran şəkli yüklənib (1206×2622). Qalıb: App Review üçün əlaqə məlumatı, göndərmək.

Codemagic-də ayda 250 pulsuz dəqiqə var; yoxlama üçün GitHub-dakı pulsuz `iOS` iş axınından istifadə edin.
