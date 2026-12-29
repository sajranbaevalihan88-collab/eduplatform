#!/usr/bin/env bash
# PostgreSQL backup, verification, and restore helper for EduPlatform Beget VPS.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/docker-compose.beget.yml"
if [[ -f "$SCRIPT_DIR/.env" ]]; then
  ENV_FILE="$SCRIPT_DIR/.env"
else
  ENV_FILE="$ROOT_DIR/.env"
fi
DC=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")

CMD="${1:-help}"
case "$CMD" in
  backup)
    TS="$(date +%Y%m%d_%H%M%S)"
    OUT="/backups/manual_${TS}.sql.gz"
    "${DC[@]}" exec -T db-backup sh -c "pg_dump --no-owner --no-acl | gzip -9 > '$OUT' && gzip -t '$OUT' && ls -lh '$OUT'"
    ;;
  list)
    "${DC[@]}" exec -T db-backup sh -c "ls -lht /backups/*.sql.gz 2>/dev/null || echo 'No backups yet'"
    ;;
  verify)
    FILE="${2:?Usage: $0 verify <filename.sql.gz>}"
    "${DC[@]}" exec -T db-backup sh -c "gzip -t '/backups/${FILE}' && echo 'OK: /backups/${FILE} is valid gzip'"
    ;;
  restore)
    FILE="${2:?Usage: $0 restore <filename.sql.gz>}"
    echo "WARNING: Restoring /backups/${FILE} into PostgreSQL. Stopping backend first..."
    "${DC[@]}" stop backend
    "${DC[@]}" exec -T db-backup sh -c "gunzip -c '/backups/${FILE}' | psql -v ON_ERROR_STOP=1"
    "${DC[@]}" start backend
    echo "Restore completed. Check /api/health/ready/."
    ;;
  *)
    echo "Usage: $0 {backup|list|verify <file>|restore <file>}"
    exit 1
    ;;
esac
