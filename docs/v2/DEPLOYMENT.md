# VPS Deployment Runbook

## First deployment

1. Point `api.scaninvo.com` to the VPS and allow inbound TCP 80/443 only.
2. Install Docker Engine with Compose and enable automatic security updates.
3. Clone the repository to a non-root deployment account.
4. Create `v2/.env` from the example. Generate independent random database and
   JWT secrets. Never reuse Firebase, Apple or AdMob credentials.
5. Put the Gemini and SMTP secrets only in `v2/.env` with mode `0600`.
   Keep `LOCAL_AUTH_ENABLED=false` during the Firebase transition. Do not enable
   password registration until outbound email verification and collision-safe
   account linking have been deployed.
6. Run `docker compose pull` and `docker compose up -d --build` from `v2`.
7. Verify `/health`, `/ready`, container logs and a test account CRUD cycle.
8. Configure daily off-site encrypted backup and external uptime checks before
   enabling clients. The included backup produces permission-restricted local
   artifacts; encrypt them before they leave the VPS.

## Client rollout

Build internal clients with:

```text
VITE_DATA_PROVIDER=v2
VITE_V2_API_URL=https://api.scaninvo.com
VITE_ADMOB_SSV_ENABLED=true
```

The client exchanges its current Firebase ID token once and then uses V2 access
and rotating refresh tokens. Do not enable V2 publicly until legacy import count,
receipt totals and images reconcile for internal accounts.

Before enabling rewarded ads, set `ADMOB_SSV_ENABLED=true`, list both production
rewarded ad unit IDs in `ADMOB_REWARDED_AD_UNITS`, and configure the AdMob SSV
callback as `https://api.scaninvo.com/v2/rewards/admob/callback`. Keep the client
and backend SSV flags identical. Google rotates verification keys; the API
fetches and caches the official keys for one hour.

## Safe update

```bash
git pull --ff-only
cd v2
docker compose build api worker
docker compose up -d api worker
docker compose ps
curl --fail https://api.scaninvo.com/ready
```

Migrations are forward-only. Take a backup before deploying a new migration.
Rollback means restoring the previous image and, when required, the pre-deploy
database backup; never edit an already-applied migration.

## Monitoring

- Alert when `/ready` fails twice, API 5xx exceeds 1%, disk exceeds 75%, or the
  oldest queued job is older than five minutes.
- Watch PostgreSQL connection usage, job retry counts, OCR latency/cost and
  receipt-create p95.
- Redact authorization headers, refresh tokens, OCR images and SMTP credentials.
