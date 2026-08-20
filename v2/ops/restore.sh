#!/bin/sh
set -eu

: "${RESTORE_DUMP:?RESTORE_DUMP is required}"
: "${ALLOW_RESTORE:?Set ALLOW_RESTORE=YES after verifying the target}"
[ "$ALLOW_RESTORE" = "YES" ] || { echo "Restore confirmation missing" >&2; exit 1; }
[ -f "$RESTORE_DUMP" ] || { echo "Dump not found" >&2; exit 1; }
docker compose stop api worker
docker compose exec -T postgres dropdb -U scaninvo --if-exists scaninvo
docker compose exec -T postgres createdb -U scaninvo scaninvo
docker compose exec -T postgres pg_restore -U scaninvo -d scaninvo --clean --if-exists < "$RESTORE_DUMP"
docker compose up -d api worker
echo "Restore completed; run reconciliation before serving traffic."
