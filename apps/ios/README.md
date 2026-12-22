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

- Debug test serverinə, Release `https://sifte.az/api` ünvanına qoşulur.
- Google girişi: serverdə `GOOGLE_IOS_CLIENT_ID`. Apple girişi: serverdə `APPLE_BUNDLE_ID=az.sifte.app` və Apple Developer
  hesabında "Sign in with Apple" icazəsi.
- Bütün ekranlar Android ilə ortaqdır. Fərqli olanlar: xəritə (Apple Maps), səslə axtarış (klaviaturanın mikrofonu), dil (iPhone ayarlarında).
- Hesab silinəndə Apple tokeni ləğv olunur: serverdə `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` yazılmalıdır.
- Mağaza üçün yığım: Codemagic, `codemagic.yaml` faylındakı `ios-release`.
