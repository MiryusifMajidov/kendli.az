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
- Hələ ortaq deyil: elan səhifəsi, axtarış, çat, elan yerləşdirmə, profil. Həmin yerlər "Tezliklə" ekranını açır.
- App Store-dan əvvəl: hesab silinəndə Apple tokeni də ləğv edilməlidir (Apple tələb edir).
