# Архитектура EduPlatform

Документ описывает модульную структуру, потоки данных, модель безопасности и схему развёртывания **EduPlatform**.

---

## 1. Высокоуровневая схема

```text
Браузер (React 18 + TypeScript + Vite PWA)
  ├── Ленивые локали (locales/ru.json, en.json, kg.json)
  ├── Ленивые тяжёлые модули (Monaco IDE, tldraw 2D, Three.js 3D, PGlite WASM, Pyodide WASM)
  ├── Web Audio / Web Speech API (BilimLingua фонетика и говорение)
  └── HTTP REST (JWT) + WebSockets (wss://)
           │
           ▼
Django 5.1 + DRF + Django Channels 4 (Daphne ASGI)
  ├── apps/accounts     — роли (student/teacher/parent/admin), JWT-ротация, привязка родителей, аудит
  ├── apps/school       — Э-Күндөлүк: журнал, веса МОиН КР, четвертные, СОУ-отчёты, БОП, HomeworkCheck
  ├── apps/lingua       — BilimLingua: 16-order LPC форманты (F1/F2/F3, Bark), Кыргызтест A1–C1, IELTS A1–C2
  ├── apps/classroom    — классы, задания, матрица оценок, QR-оплата и проверка чеков
  ├── apps/assessments  — тесты с античитом (ShotGuard) и Школьная Мафия Live (WebSocket)
  ├── apps/content      — декомпозированный модуль:
  │     ├── media_views.py        — раздача медиа с проверкой прав, MediaBlob, валидация magic bytes
  │     ├── file_views.py         — загрузка и превью PDF/DOCX/Excel
  │     ├── presentation_views.py — PowerPoint-редактор, слайды, импорт/экспорт PPTX
  │     └── views.py              — фасад обратной совместимости
  ├── apps/lessons      — конструктор уроков из блоков
  ├── apps/word         — мини-Word и экспорт/импорт .docx (с HTML-санитизацией)
  ├── apps/code         — песочница кода (HTTP + WS) и SQL-задачи
  ├── apps/messages     — защищённый чат (родитель ↔ учитель классов ребёнка / админ)
  ├── apps/portfolio    — портфолио ученика и синхронизация результатов BilimLingua
  └── apps/board, catalog, notes
           │
           ▼
PostgreSQL 16 (основная БД + MediaBlob)  +  Redis 7 (кэш / Channels)
```

---

## 2. Производительность фронтенда (Code Splitting)

В `frontend/vite.config.ts` настроена строгая изоляция чанков:
- `index-*.js` + `vendor-*.js` — минимальный стартовый бандл (~377 КБ gzip).
- `vite/preload-helper` принудительно закреплён в `vendor`, чтобы `vendor-monaco` (~780 КБ gzip) не попадал в статические зависимости лендинга.
- Тяжёлые движки (`vendor-monaco`, `vendor-tldraw`, `vendor-three`, `vendor-pdf`, `vendor-docs`, `vendor-pglite`, `vendor-sql`) загружаются лениво только при открытии соответствующего раздела.
- Переводы `en.json` и `kg.json` подгружаются динамически через `import()` при переключении языка.

---

## 3. Безопасность

- **Аутентификация и RBAC:** SimpleJWT с ротацией токенов, строгая изоляция ролей (`TeacherWriteMixin`, `IsOwnerOrReadOnly`, проверка привязки `ParentLink` и `Enrollment.access_granted`).
- **Загрузка файлов:** whitelist расширений, запрет `.svg/.html/.js`, проверка магических байтов (`%PDF-`, `PK\x03\x04`, `PIL.Image.verify()`).
- **XSS-защита:** строгий whitelist-санитизатор HTML на фронтенде (`sanitizeWordHtml`) и бэкенде (`apps.word.views.sanitize_html`).
- **HTTP-заголовки продакшена:** `Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

---

## 4. CI/CD и тестирование

Пайплайн `.github/workflows/ci.yml` запускается на каждый `push` / `pull_request` в `main`:
- **Backend:** `ruff` (критические ошибки синтаксиса/импортов), `manage.py check`, `makemigrations --check --dry-run`, полный прогон автотестов (`apps.tests_security`, `apps.school.tests_kundoluk`, `apps.lingua.tests`, `apps.tests_production_e2e`, `apps.word.tests`, `apps.content.tests`).
- **Frontend:** `npx tsc --noEmit`, `npm test` (Vitest + Testing Library), `npm run build` (Vite production build).
