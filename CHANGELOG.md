# Changelog

Все заметные изменения **EduPlatform** фиксируются в этом файле в формате [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/).

## [2.0.0] — 2026-12-29

### Added
- **Надёжность прода и наблюдаемость:** `RequestIDMiddleware` (`X-Request-ID`), структурированное JSON-логирование, предупреждение о медленных запросах (`> 1.5s`), readiness-эндпоинт `/api/health/ready/` (БД + кэш + проверка миграций), опциональный хук `SENTRY_DSN` без PII.
- **OpenAPI 3.0 документация:** интеграция `drf-spectacular` (`/api/schema/` и `/api/docs/`) с зарегистрированной схемой `BearerJWT` (`PasswordStampJWTAuthentication`).
- **Инфраструктура Beget VPS:** автобэкапы PostgreSQL (`db-backup` с ротацией 14 дней и проверкой `gzip -t`), скрипты `deploy/safe_deploy.sh` (с автооткатом при сбое readiness) и `deploy/backup_restore.sh`, ротация Docker-логов (`10m × 5`), изолированная сеть `internal: true`, аутентификация Redis (`--requirepass`), healthcheck PgBouncer.
- **Защита админки и HTTP CSP:** `AdminLoginThrottleMiddleware` (HTTP 429 при переборе), настраиваемый `ADMIN_URL_PATH`, HTTP-заголовок `Content-Security-Policy` с `frame-ancestors 'none'` в `deploy/Caddyfile`.
- **Новые автотесты и CI на PostgreSQL 16 + Redis 7:** добавлены тесты `apps/classroom/tests.py`, `apps/assessments/tests.py`, `apps/code/tests.py`, `apps/messages/tests.py`, `apps/school/tests_kundoluk_calc.py`, `frontend/src/__tests__/mediaUrl.test.ts`, `About.test.tsx`; CI проверяет `ruff`, `manage.py check --deploy`, `spectacular --validate`, `eslint`, `tsc`, `vitest`, `vite build` и покрытие на PostgreSQL 16.
- **Модульный кинетический `/about`:** авторская золотая Түндүк-Астролябия (0 WebGL, 60–144 FPS), векторный силуэт гор Тянь-Шаня, чистые полноэкранные кадры платформы без сайдбара.
- **Эксплуатационная документация:** `docs/RUNBOOK.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `.editorconfig`, `pyproject.toml`, `.eslintrc.cjs`, `.github/pull_request_template.md`.

### Changed
- **PgBouncer Transaction Pooling fix:** `USE_PGBOUNCER=1` теперь корректно выставляет `DISABLE_SERVER_SIDE_CURSORS = True` и `CONN_MAX_AGE = 0`; глобальный `ATOMIC_REQUESTS` отключён для read-only запросов.
- **Декомпозиция архитектуры:** вынесены `apps/school/services/kundoluk_calc.py`, `apps/content/services/pptx_import.py` (`presentation_views.py`: `2 202 → 322` строк) и `frontend/src/pages/about/`.
- **Э-Күндөлүк и Конструктор уроков:** упрощены термины журнала, добавлена справка `? Как пользоваться`, убрана кнопка добавления блока `Код` в конструкторе уроков (7 блоков).
- **Dockerfile & зависимости:** обновлено до `python:3.12-slim` (паритет с CI), исключён `frontend/` из backend-образа через `.dockerignore`, запинен `requests==2.32.3`, `@types/three` перенесён в `devDependencies`.

### Fixed
- Устранены все `50` голых `except:` и предупреждения `ruff` (`S102/S324`).
- Выровнен `Permissions-Policy: microphone=(self)` между Django `SecurityHeadersMiddleware` и `Caddyfile`.
- Устранена регистрозависимая проверка `javascript:`/`vbscript:` в `frontend/src/api/client.ts` (`mediaUrl`).
- Исправлены все `34` замечания ESLint по фронтенду.

## [1.0.0] — 2026-12-24
- Первый полностековый релиз на Beget VPS: единая сцена урока (Lesson Stage с Keep-Alive), 10 3D-лабораторий, курсы на 1 000 уровней (Кыргызский, Английский, Python), BilimLingua, Э-Күндөлүк, Word/PowerPoint-редакторы, PostgreSQL 18 WASM, 16 игр класса.
