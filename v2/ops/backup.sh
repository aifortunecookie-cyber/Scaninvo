#!/bin/sh
set -eu

: "${BACKUP_DIR:?BACKUP_DIR is required}"
mkdir -p "$BACKUP_DIR"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
umask 077
docker compose exec -T postgres pg_dump -U scaninvo -d scaninvo -Fc > "$BACKUP_DIR/postgres-$timestamp.dump"
docker run --rm -v v2_receipt_uploads:/source:ro -v "$BACKUP_DIR:/backup" alpine \
  tar -C /source -czf "/backup/uploads-$timestamp.tar.gz" .
sha256sum "$BACKUP_DIR/postgres-$timestamp.dump" "$BACKUP_DIR/uploads-$timestamp.tar.gz" > "$BACKUP_DIR/checksums-$timestamp.txt"
echo "Backup completed: $timestamp"
