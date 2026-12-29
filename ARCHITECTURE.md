# Архитектура EduPlatform

Документ описывает модульную структуру, потоки данных, модель безопасности, наблюдаемость и схему продакшен-развёртывания **EduPlatform**.

---

## 1. Высокоуровневая схема продакшена (Beget VPS)

```text
Браузер (React 18 + TypeScript + Vite PWA)
  ├── Ленивые локали (locales/ru.json, en.json, kg.json)
  ├── Ленивые тяжёлые модули (Monaco IDE, tldraw 2D, Three.js 3D, PGlite WASM, Pyodide WASM)
  ├── Модульный /about (pages/about/: TundukAstrolabeCanvas, TianShanHorizon, aboutCopy — 0 WebGL, 60–144 FPS)
  └── HTTP REST (JWT) + WebSockets (wss://)
           │
           ▼
Caddy 2.8 (edge network — Auto-HTTPS HTTP/2+3, HTTP CSP + HSTS + Permissions-Policy)
  ├── /assets/*, /models/*, /about/*  → статика SPA (immutable cache)
  ├── /static/*                       → Django staticfiles (immutable cache)
  └── /api/*, /ws/*, /media/*, /admin/ → reverse_proxy backend:8000 (таймауты transport http)
           │
           ▼
Django 5.1 + DRF + drf-spectacular (OpenAPI 3.0) + Django Channels 4 (Daphne ASGI, Python 3.12)
  ├── Middleware: RequestIDMiddleware (X-Request-ID, JSON logs, slow-req >1.5s)
  │               SecurityHeadersMiddleware (microphone=(self), CORP, no-store auth)
  │               AdminLoginThrottleMiddleware (HTTP 429 защита логина админки)
  ├── apps/accounts     — роли (student/teacher/parent/admin), PasswordStampJWTAuthentication, аудит
  ├── apps/school       — Э-Күндөлүк + чистый расчётный сервис services/kundoluk_calc.py (веса МОиН КР, СОУ)
  ├── apps/lingua       — BilimLingua: 16-order LPC форманты (F1/F2/F3, Bark), Кыргызтест A1–C1, IELTS A1–C2
  ├── apps/duolingo     — 1 000 уровней A1–C2 (Кыргызский, Английский, Python) + сертификаты
  ├── apps/classroom    — классы, задания, матрица оценок, QR-оплата и проверка чеков
  ├── apps/assessments  — тесты с античитом (ShotGuard), Live Quiz и Школьная Мафия Live (WS)
  ├── apps/content      — декомпозированный модуль:
  │     ├── media_views.py          — раздача медиа с проверкой прав, MediaBlob, валидация magic bytes
  │     ├── file_views.py           — загрузка и превью PDF/DOCX/Excel
  │     ├── presentation_views.py   — тонкий DRF ViewSet (322 строки)
  │     ├── services/pptx_import.py — изолированный конвейер импорта PPTX/PDF
  │     └── pptx_export.py          — генерация нативных файлов .pptx
  ├── apps/lessons      — конструктор уроков и Lesson Stage (Keep-Alive между блоками и режимами)
  ├── apps/word         — мини-Word и экспорт/импорт .docx (с двойной HTML-санитизацией)
  ├── apps/code         — песочница кода (fail-closed AST allowlist + rlimit + whitelist env)
  ├── apps/messages     — защищённый чат (родитель ↔ учитель классов ребёнка / админ)
  └── apps/portfolio, board, catalog, notes
           │
           ▼ (internal: true Docker network)
PgBouncer (POOL_MODE=transaction, DISABLE_SERVER_SIDE_CURSORS=True, CONN_MAX_AGE=0)
  └── PostgreSQL 16 + pgvector + ежедневный db-backup (gzip -t, 14 дней retention)
Redis 7 (--requirepass, кэш, троттлинг, Channels)
```

---

## 2. Производительность фронтенда (Code Splitting)

В `frontend/vite.config.ts` настроена строгая изоляция чанков:
- Стартовый бандл не тянет ни `vendor-monaco`, ни `vendor-tldraw`, ни `vendor-three`, ни `vendor-pglite`.
- `vite/preload-helper` принудительно закреплён в `vendor`, чтобы `vendor-monaco` не попадал в статические зависимости лендинга.
- Переводы `en.json` и `kg.json` подгружаются динамически через `import()` при переключении языка.

---

## 3. Безопасность, наблюдаемость и эксплуатация

- **Безопасность:** подробная модель угроз и заголовки описаны в [SECURITY.md](SECURITY.md).
- **Эксплуатация прода:** процедуры деплоя (`deploy/safe_deploy.sh`), автоотката и бэкапов (`deploy/backup_restore.sh`) описаны в [docs/RUNBOOK.md](docs/RUNBOOK.md).
- **OpenAPI 3.0:** интерактивная схема `/api/schema/` и Swagger UI `/api/docs/` (`drf-spectacular`).

---

## 4. CI/CD и тестирование

Пайплайн [.github/workflows/ci.yml](.github/workflows/ci.yml) запускается на каждый `push` / `pull_request` в `main`:
- **Backend (PostgreSQL 16 + Redis 7 service containers):** `ruff check` (`pyproject.toml`, включая правила безопасности `S` и запрет голых `except:`), `manage.py check --deploy --fail-level WARNING`, `makemigrations --check --dry-run`, `spectacular --validate`, `coverage run manage.py test` по всем 12 тестовым модулям и `pip-audit`.
- **Frontend:** `npm run lint` (ESLint + `@typescript-eslint` + `react-hooks`), `npx tsc --noEmit`, `npm test` (Vitest + Testing Library), `npm run build` и `npm audit`.
