# Firebase to V2 Migration Checklist

1. Export users and their `receipts`, `customers`, `projects`, and `analyses`
   subcollections to the JSON shape accepted by `npm run import:legacy`.
   Customer/project `members` arrays are normalized into folder memberships.
2. Import into a staging database first. The importer preserves legacy IDs and
   can be rerun because inserts are idempotent.
3. Copy receipt images to the private upload volume, calculate SHA-256, insert
   upload records and replace Firebase download URLs only after checksums match.
4. Compare per user: receipt count, total amount by currency, customer/project
   count, membership tier and newest/oldest receipt dates.
5. Run internal users with V2 reads. Investigate every mismatch before writes.
6. Enable V2 writes in cohorts and keep a rollback build configured for Firebase.
7. After at least one stable release cycle, freeze Firebase writes, perform the
   final delta import, reconcile again and retain encrypted backups.

Authentication passwords are not exported by Firebase. Existing signed-in users
use the Firebase exchange bridge; signed-out users complete a verified account
claim/reset flow before Firebase Auth can be retired.

Local password registration must remain disabled during this process. Otherwise
an unverified address could be pre-registered before its Firebase owner is
imported. The production default is therefore `LOCAL_AUTH_ENABLED=false`.
