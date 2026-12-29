# Production Operations Runbook (Beget VPS)

Практическое руководство по эксплуатации, безопасному деплою, откату и резервному копированию **EduPlatform** на VPS (Docker Compose + Caddy + Daphne ASGI + PgBouncer + PostgreSQL 16 + Redis 7).

---

## 1. Архитектура продакшена

```text
Internet (HTTPS 443 / HTTP3)
  └── Caddy 2.8 (edge network)
        ├── /assets/*, /models/*, /about/*  →  static SPA (frontend/dist, immutable cache)
        ├── /static/*                       →  Django staticfiles (immutable cache)
        └── /api/*, /ws/*, /media/*, /admin/ → reverse_proxy backend:8000 (Daphne ASGI)
                                                  ├── PgBouncer (transaction pool, internal network)
                                                  │     └── PostgreSQL 16 + pgvector (internal network)
                                                  ├── Redis 7 (--requirepass, internal network)
                                                  └── db-backup (ежедневный pg_dump, 14 дней retention)
```

> **Важно:** `db`, `pgbouncer`, `redis` и `db-backup` изолированы во внутренней Docker-сети `internal: true` и недоступны снаружи.

---

## 2. Проверка здоровья сервисов

- **Liveness (живой процесс + БД):**
  ```bash
  curl -fsS https://edu.kwskgz7d.beget.tech/api/health/
  ```
- **Readiness (БД + кэш + 0 неприменённых миграций + PgBouncer):**
  ```bash
  curl -fsS https://edu.kwskgz7d.beget.tech/api/health/ready/
  ```
- **Статус всех контейнеров и потребление памяти:**
  ```bash
  docker compose --env-file .env -f deploy/docker-compose.beget.yml ps
  docker stats --no-stream
  ```
- **Структурированные JSON-логи (по `request_id`):**
  ```bash
  docker compose --env-file .env -f deploy/docker-compose.beget.yml logs --tail=100 backend | grep "<request_id>"
  ```

---

## 3. Безопасный деплой (с автобэкапом и автооткатом)

Никогда не делайте `git pull && docker compose up -d` вслепую. Используйте штатный скрипт:

```bash
cd /opt/edu-platform
git pull --ff-only origin main
chmod +x deploy/safe_deploy.sh deploy/backup_restore.sh
./deploy/safe_deploy.sh
```

Что делает `safe_deploy.sh`:
1. Снимает pre-deploy бэкап PostgreSQL (`pg_dump | gzip` + проверка `gzip -t`).
2. Тегирует текущий образ `eduplatform-backend:rollback-prev`.
3. Собирает фронтенд (`npm ci && npm run build`).
4. Собирает свежий Docker-образ `backend` (Python 3.12).
5. Выполняет `migrate --noinput` и `collectstatic --noinput` в отдельном одноразовом контейнере.
6. Перезапускает `backend` и `caddy`, затем опрашивает `/api/health/ready/`. Если проверка не прошла — **автоматически откатывает `backend` на `rollback-prev`**.

---

## 4. Экстренный откат (за 30 секунд)

```bash
docker tag eduplatform-backend:rollback-prev eduplatform-backend:latest
docker compose --env-file .env -f deploy/docker-compose.beget.yml up -d --no-deps backend
```

Если в релизе была несовместимая миграция, сначала откатите её (`python manage.py migrate <app> <prev_migration>`) или восстановите pre-deploy бэкап БД.

---

## 5. Резервное копирование и восстановление PostgreSQL

Автоматический контейнер `db-backup` снимает сжатый дамп раз в сутки и хранит 14 дней в Docker-томе `pgbackups`.

```bash
# Снять ручной бэкап прямо сейчас
./deploy/backup_restore.sh backup

# Посмотреть список бэкапов
./deploy/backup_restore.sh list

# Проверить целостность архива
./deploy/backup_restore.sh verify eduplatform_20261229_030000.sql.gz

# Восстановить БД из бэкапа (останавливает backend на время заливки)
./deploy/backup_restore.sh restore eduplatform_20261229_030000.sql.gz
```

---

## 6. Ротация секретов и обслуживание

- **Обязательные секреты в `.env`:** `DJANGO_SECRET_KEY` (≥32 символа), `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `SITE_DOMAIN`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`.
- **Рекомендуемые продовые настройки:** `ADMIN_URL_PATH=<секретный-префикс>/`, `ENABLE_API_DOCS=0`, `LOG_FORMAT=json`, `SENTRY_DSN=<опционально>`.
- **Очистка старых Docker-образов (раз в месяц):**
  ```bash
  docker image prune -f --filter "until=168h"
  ```
