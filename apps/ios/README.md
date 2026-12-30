# iOS tətbiqi

Ekranlar Kotlin-dədir və Android ilə ortaqdır (`apps/android`, Compose Multiplatform). Buradakı Xcode layihəsi yalnız
qabıqdır: `:ios` modulundan yığılan `SifteShared` framework-ünü açır.

Yığmaq üçün Mac lazımdır (Xcode, JDK 17, `brew install xcodegen`):

```bash
cd apps/ios
xcodegen generate
open Sifte.xcodeproj
```

Mac olmadan: GitHub Actions-da `iOS` iş axını simulyator üçün yığır və ekran görüntüsünü artefakt kimi saxlayır.
Windows-da iOS kodunun kompilyasiyasını yoxlamaq olur: `./gradlew :ios:compileKotlinIosArm64`.

- Debug və Release eyni canlı xidmətə (`https://sifte.az/api`) qoşulur: Debug-da yerləşdirilən elanı hamı görür. Lokal API üçün
  `SIFTE_API_URL` dəyərini dəyişin, məsələn `xcodebuild … SIFTE_API_URL=http://localhost:3000/api` (Debug-da HTTP-yə icazə var).
- Yeniləmə ekranına baxmaq üçün Debug-da başqa yığım nömrəsi göstərmək olar: `simctl launch … az.sifte.app -fakeBuild 1`
  (Android-də `-Psifte.build=1`).
- Google girişi: serverdə `GOOGLE_IOS_CLIENT_ID`. Apple girişi: serverdə `APPLE_BUNDLE_ID=az.sifte.app` və Apple Developer
  hesabında "Sign in with Apple" icazəsi.
- Bütün ekranlar Android ilə ortaqdır. Fərqli olanlar: xəritə (Apple Maps), səslə axtarış (klaviaturanın mikrofonu), dil (iPhone ayarlarında).
- Hesab silinəndə Apple tokeni ləğv olunur: serverdə `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` yazılmalıdır.
- Mağaza üçün yığım: Codemagic, `codemagic.yaml` faylındakı `ios-release`.
