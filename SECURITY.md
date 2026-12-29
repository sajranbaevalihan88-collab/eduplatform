# Политика безопасности EduPlatform (Security Policy)

## Модель защиты

EduPlatform работает со школьными данными, оценками и несовершеннолетними учениками, поэтому ключевые меры безопасности встроены на уровне архитектуры:

1. **Аутентификация и контроль доступа (RBAC):**
   - JWT (SimpleJWT) с ротацией refresh-токенов, blacklist после ротации и мгновенной инвалидацией старых токенов при смене пароля (`PasswordStampJWTAuthentication`).
   - Жёсткая изоляция ролей (`student`, `teacher`, `parent`, `admin`): саморегистрация не позволяет получить роль `teacher` или `admin`.
   - Приватные медиа (`/media/payment_receipts/`, `/media/uploads/`, `/media/achievements/`) проверяют права доступа (`ParentLink`, `Enrollment.access_granted`, владелец) и никогда не отдаются напрямую из публичной раздачи.
   - Защита логина Django Admin от перебора паролей (`AdminLoginThrottleMiddleware`, HTTP `429`) + возможность смены пути через `ADMIN_URL_PATH`.

2. **Сетевые заголовки и защита от XSS / Clickjacking:**
   - HTTP-заголовки на уровне Caddy и Django: `Strict-Transport-Security` (1 год + preload), `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin`, единый `Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()`.
   - Двойная HTML-санитизация Word-документов (фронтенд `sanitizeWordHtml` + бэкенд `apps.word.views.sanitize_html`), защита от CSS-инъекций в `data-word-meta`, case-insensitive блокировка `javascript:` / `vbscript:` / `data:text/html` в `mediaUrl`.

3. **Защита загрузок и песочницы кода:**
   - Проверка расширений (запрет `.svg/.html/.js`), magic bytes (`%PDF-`, `PK\x03\x04`, `PIL.Image.verify()`) и защита от OOXML zip-bomb (`apps.common.safety.validate_ooxml_zip`).
   - Песочница кода (`apps/code/`): fail-closed Python AST allowlist безопасных модулей, блокировка PEP 263 `coding:`, запрет `open/eval/exec/os/subprocess/socket`, очищенный whitelist `env`, ОС-лимиты `RLIMIT_AS/CPU/FSIZE/NOFILE/NPROC`, ограничение вывода (`32 KB`) и параллельности.

4. **Инфраструктурная изоляция:**
   - PostgreSQL 16, PgBouncer и Redis 7 изолированы во внутренней Docker-сети `internal: true`, Redis защищён `--requirepass`, в Sentry отключена передача PII (`send_default_pii=False`).

## Сообщить об уязвимости

Если вы нашли уязвимость безопасности, **не открывайте публичный Issue**. Напишите автору проекта напрямую с описанием шагов воспроизведения и ожидаемого поведения — исправление и тест-регрессия выпускаются в приоритетном порядке.
