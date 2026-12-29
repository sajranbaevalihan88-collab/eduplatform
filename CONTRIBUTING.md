# Руководство для разработчиков (Contributing)

## Локальный запуск

```bash
# 1. Backend (SQLite для быстрого старта)
python -m venv .venv
.venv/Scripts/activate   # Windows (или source .venv/bin/activate на Linux/macOS)
pip install -r requirements.txt
USE_SQLITE=1 DEBUG=True python manage.py migrate
USE_SQLITE=1 DEBUG=True python manage.py runserver 127.0.0.1:8001

# 2. Frontend
cd frontend
npm ci
npm run dev
```

## Обязательные проверки перед PR

```bash
# Backend
ruff check apps/ backend/
DEBUG=False DJANGO_SECRET_KEY=ci-test-secret-key-eduplatform-production-check-2026-x9k4m2p7q1 PROXY_TERMINATES_SSL=1 USE_SQLITE=1 python manage.py check --deploy --fail-level WARNING
USE_SQLITE=1 DEBUG=True python manage.py makemigrations --check --dry-run
USE_SQLITE=1 DEBUG=True python manage.py test apps.tests_security apps.school.tests_kundoluk apps.school.tests_kundoluk_calc apps.classroom.tests apps.assessments.tests apps.code.tests apps.messages.tests apps.word.tests apps.content.tests

# Frontend
cd frontend
npm run lint
npx tsc --noEmit
npm test -- --run
npm run build
```

## Правила коммитов и кода

- Формат коммитов: **Conventional Commits** (`feat(kundoluk): ...`, `fix(security): ...`, `refactor(content): ...`, `docs(runbook): ...`).
- Никаких голых `except:`, никаких секретов в коде, никаких заглушек `TODO` в продакшен-путях.
- Любой фикс безопасности обязан сопровождаться автотестом-регрессией.
