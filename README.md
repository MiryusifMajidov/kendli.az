# kəndli.az

Kənd təsərrüfatı elanları platforması: veb, Android (Kotlin), iOS (Swift).

| Qovluq | Nədir |
| --- | --- |
| `apps/api` | Backend — NestJS (TypeScript), PostgreSQL + PostGIS, Redis, S3 (SeaweedFS) |
| `apps/web` | Veb — Next.js: tanıtım səhifəsi (`/`) və platforma (`/elanlar`, `/elan/[id]`) |
| `apps/android` | Android tətbiqi — Kotlin + Jetpack Compose (növbəti mərhələ) |
| `apps/ios` | iOS tətbiqi — Swift + SwiftUI, Codemagic ilə yığılır (Android-dən sonra) |
| `packages/shared` | Ortaq məntiq: vahid qiyməti hesablaması, vahidlər, manat formatı |
| `infra` | Docker Compose (lokal və server), Caddy |

## Lokal işə salmaq

```bash
npm install
npm run infra:up                      # Postgres (55432), Redis, SeaweedFS
cp apps/api/.env.example apps/api/.env
npm run build -w @kendli/shared
npm run db:migrate -w @kendli/api
npm run dev:api                       # http://localhost:3000/api/docs
npm run dev:web -- -p 3001            # http://localhost:3001
```

Lokalda giriş kodu SMS ilə göndərilmir, API loguna yazılır.

## Qaydalar

- Pul məbləğləri qəpiklə tam ədəd kimi saxlanılır.
- Kartlarda yalnız satıcının seçdiyi vahid göstərilir.
- Elan növləri bazadakı `listing_types` cədvəlindədir; "Digər" ilə gələn elanlar moderator tərəfindən yeni növə köçürülür.
- Serverdə internetə yalnız Caddy (80/443) açıqdır.
