# Scaninvo V2 Architecture

## Objective

V2 moves business data, quotas, OCR orchestration, reporting, invitations and
file storage to the Scaninvo VPS while keeping V1 operational during migration.
The mobile client switches with `VITE_DATA_PROVIDER=v2`; Firebase remains a
temporary rollback provider until migration reconciliation is complete.

## Runtime

- `api`: Fastify/TypeScript REST API, authentication, authorization and quotas.
- `worker`: database-backed, retryable OCR jobs. Expense analyses use the API
  synchronously and are stored after schema validation.
- `postgres`: source of truth for users, receipts, folders and audit records.
- `receipt_uploads`: private Docker volume for receipt images; only API and
  worker containers can mount it.
- `caddy`: TLS termination, compression and reverse proxy on the VPS.

## Migration phases

1. Deploy V2 privately and run health/smoke tests.
2. Import Firebase users and documents with stable legacy IDs.
3. Enable dual-read comparison for internal accounts.
4. Enable V2 writes for internal accounts, then a percentage rollout.
5. Reconcile counts/totals/images and make V2 the primary provider.
6. Keep Firebase read-only for at least one release cycle before removal.

## Compatibility principles

- Receipt field names stay compatible with the current Turkish-domain model.
- Receipt creation supports `Idempotency-Key` to prevent duplicate scans.
- Money is stored as `numeric(14,2)`, never floating point.
- Server-side authorization and quotas are authoritative.
- Images are private and stream only through an authenticated, authorized API.
- OCR providers implement one interface. Gemini is the initial provider and can
  be compared with Azure Document Intelligence, Google Document AI or a local
  PaddleOCR pipeline without changing the client.

## Initial service-level targets

- Cached/list API p95 below 150 ms on the VPS region.
- Receipt create/update p95 below 250 ms excluding image upload and OCR.
- OCR jobs are durable and retryable; no scan is lost on process restart.
- Nightly encrypted PostgreSQL and receipt-image backup with restore drills.

## Data lifecycle

- Deleting a receipt also removes its unreferenced private image.
- Unattached uploads are removed after 24 hours.
- Consistent with the V1 product text, free-plan receipts from previous calendar
  months are removed by worker maintenance. Paid-plan receipts are retained
  while the membership remains active.
- Account deletion removes database rows and uploaded files.
