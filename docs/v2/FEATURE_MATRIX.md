# V1 to V2 Feature Matrix

| Capability | V1 source | V2 owner | Migration rule |
|---|---|---|---|
| Email authentication | Firebase Auth | API/JWT | Existing users claim account by verified email |
| Apple/Google login | Firebase Auth | Verified Firebase bridge, then OIDC | Link only verified provider email during staged migration |
| Profile/settings | Firestore user doc | PostgreSQL | Preserve language, currency, theme and budget |
| Membership/quota | Client + Firestore | PostgreSQL transaction | Server is authoritative |
| Rewarded scan credit | Client + Firestore | AdMob SSV + API transaction | ECDSA-verified, transaction-ID-idempotent reward |
| Receipt CRUD | Firestore subcollection | PostgreSQL | Preserve legacy receipt ID |
| Receipt images | Firebase Storage | Private VPS volume | Copy, checksum, then switch key |
| OCR | Firebase Function/Gemini | OCR provider + jobs | Same receipt response contract |
| Expense analysis | Firebase Function/Gemini | Schema-validated analysis API | Preserve report schema |
| Customers/projects | Firestore subcollections | PostgreSQL | Preserve IDs and relationships |
| Folder invitations | Embedded arrays | Membership table | Normalize roles/status |
| Organizations | Firestore collections | PostgreSQL | Normalize owners/members/quota |
| Admin/logs | Firestore queries | Admin API/audit log | Role-gated and paginated |
| Export/delete account | Client/Firebase | Authenticated API | Auditable export and cascading deletion |
