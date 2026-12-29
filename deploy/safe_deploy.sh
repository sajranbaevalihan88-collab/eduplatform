#!/usr/bin/env bash
# Safe zero-guesswork production deploy for EduPlatform on Beget VPS.
# Features: pre-deploy PostgreSQL snapshot, explicit migration step, /api/health/ready/ gate, automatic rollback on failure.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/docker-compose.beget.yml"
if [[ -f "$SCRIPT_DIR/.env" ]]; then
  ENV_FILE="$SCRIPT_DIR/.env"
else
  ENV_FILE="$ROOT_DIR/.env"
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[safe_deploy] ERROR: $ENV_FILE not found" >&2
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "$ENV_FILE"
set +a

DC=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")

echo "[1/6] Creating pre-deploy PostgreSQL backup..."
"$SCRIPT_DIR/backup_restore.sh" backup

PREV_IMAGE="$(docker images -q eduplatform-backend:latest || true)"
if [[ -n "$PREV_IMAGE" ]]; then
  docker tag "$PREV_IMAGE" eduplatform-backend:rollback-prev
  echo "[2/6] Tagged previous backend image for rollback: $PREV_IMAGE"
else
  echo "[2/6] No previous backend image found (initial deploy)."
fi

echo "[3/6] Building frontend SPA..."
(cd "$ROOT_DIR/frontend" && npm ci && npm run build)

echo "[4/6] Building backend Docker image..."
"${DC[@]}" build backend

echo "[5/6] Running database migrations in isolated release container..."
"${DC[@]}" run --rm backend python manage.py migrate --noinput
"${DC[@]}" run --rm backend python manage.py collectstatic --noinput

echo "[6/6] Restarting backend & caddy and verifying /api/health/ready/..."
"${DC[@]}" up -d --no-deps backend caddy

READY=0
for i in $(seq 1 20); do
  if "${DC[@]}" exec -T backend python -c "import urllib.request; r=urllib.request.urlopen('http://127.0.0.1:8000/api/health/ready/', timeout=3); assert r.status == 200" 2>/dev/null; then
    READY=1
    break
  fi
  echo "  waiting for readiness ($i/20)..."
  sleep 2
done

if [[ "$READY" -ne 1 ]]; then
  echo "[safe_deploy] ERROR: Readiness check failed! Rolling back..." >&2
  if [[ -n "$PREV_IMAGE" ]]; then
    docker tag eduplatform-backend:rollback-prev eduplatform-backend:latest
    "${DC[@]}" up -d --no-deps backend
    echo "[safe_deploy] Rolled back backend to previous image." >&2
  fi
  exit 1
fi

echo "[safe_deploy] SUCCESS: EduPlatform is live and ready at https://${SITE_DOMAIN:-localhost}"
