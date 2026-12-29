FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer libreoffice-impress \
    libpq-dev gcc \
    nodejs \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN python manage.py collectstatic --noinput || true \
    && useradd --create-home --shell /bin/bash appuser \
    && mkdir -p /app/media /app/staticfiles \
    && chown -R appuser:appuser /app

USER appuser

ENV PORT=8000
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
    CMD python -c "import os, urllib.request; r=urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8000\")}/api/health/', timeout=4); assert r.status == 200"

# Миграции гоняем при старте контейнера (либо отдельным шагом в deploy/safe_deploy.sh).
# set -e гарантирует, что при ошибке миграции процесс остановится сразу с понятным логом.
# Daphne (ASGI): отдаёт и HTTP REST, и WebSocket (ws/run, ws/quiz, ws/mafia).
CMD set -e; \
    python manage.py migrate --noinput; \
    exec python -m daphne -b 0.0.0.0 -p "${PORT:-8000}" backend.asgi:application
