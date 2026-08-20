# Scaninvo V2

V2 is the VPS-backed Scaninvo runtime. It is disabled in the shipped client
until `VITE_DATA_PROVIDER=v2` and `VITE_V2_API_URL=https://api.scaninvo.com`
are supplied at build time.

## Local verification

1. Copy `.env.example` to `.env` and replace every placeholder.
2. Run `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build postgres api worker`.
3. Check `http://127.0.0.1:8080/health` and `/ready`.
4. Run `cd api && npm test && npm run typecheck`.

The API container applies ordered SQL migrations before it starts. Production
PostgreSQL is attached only to the internal Docker network. Caddy is the only
public entry point.

## Main endpoints

- `/v2/auth/*`: local login, refresh rotation and Firebase transition exchange.
- `/v2/me/*`: profile, settings, membership/bootstrap state.
- `/v2/receipts/*`: receipt CRUD, filtering and usage summary.
- `/v2/uploads/*`: authenticated private receipt images.
- `/v2/ocr/*`: synchronous OCR and durable asynchronous OCR jobs.
- `/v2/folders/*`: customers, projects and invitations.
- `/v2/organizations/*`: organizations and members.
- `/v2/analyses/*`: AI expense reports and quotas.
- `/v2/account/*`: user data export and account deletion.
- `/v2/admin/*`: role-gated users, receipts, logs and metrics.

## Commands

```bash
cd v2/api
npm ci
npm run typecheck
npm test
npm run build
npm run migrate
npm run import:legacy -- /secure/path/firebase-export.json
```
