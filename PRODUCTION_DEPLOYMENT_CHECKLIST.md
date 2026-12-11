# iSharp Academy — Production Deployment Checklist

**Status:** Pre-Deployment Only — **DO NOT EXECUTE** until isolated PostgreSQL migration, staging E2E, private media migration, and SMS OTP decisions are resolved.

---

## 1. Pre-Deployment Prerequisites
- [ ] **Isolated PostgreSQL Migration Test Passed:** All 23 migrations (`20261031053951_phase_1_core_schema` through `20261210180000_add_dpp_state_and_rate_limit_buckets`) executed cleanly on the isolated test DB.
- [ ] **Staging Browser E2E Passed:** Login, student dashboard, DPP persistence, exam runner (start/autosave/refresh/submit/result), private media streaming, and admin sections verified in Chrome/Edge across mobile (`360px`/`390px`) and desktop (`1440px`).
- [ ] **Demo OTP Decision Resolved:** Either configure an approved production SMS provider in `DemoOtpService`, temporarily set `DEMO_OTP_PROVIDER=mock` with `DEMO_ALLOW_MOCK_IN_DEPLOYED=true` (client demo only), or leave `DEMO_ALLOW_MOCK_IN_DEPLOYED` unset so `/demo-test` fails closed (`503`).
- [ ] **Private Media Bucket Confirmed:** Ensure the Supabase Storage `question-media` bucket (`QUESTION_MEDIA_BUCKET`) is configured as **private** (no public anonymous object reads) and policies prevent silent in-place overwrites of historical assets.

## 2. Database Backup & Migration Order
1. [ ] **Take Full Backup:** Create a full point-in-time snapshot / logical backup (`pg_dump`) of the production Supabase PostgreSQL database before running any migrations or data scripts.
2. [ ] **Verify Direct Connection:** Confirm `DIRECT_URL` points to the direct PostgreSQL connection (not the session/transaction pooler) for DDL execution.
3. [ ] **Inspect Pending Migrations:** Run `npx prisma migrate status` in `api/`.
4. [ ] **Apply Migrations in Order:** Run `npx prisma migrate deploy` in `api/` (never use `prisma db push` in production). Verify all 23 migrations are applied, including:
   - `20261128180000_add_admin_settings_roles_audit_logs`
   - `20261128190000_add_immutable_question_snapshots`
   - `20261128200000_add_performance_indexes`
   - `20261129120000_enhance_admin_audit_logs`
   - `20261210120000_add_chapter_topics`
   - `20261210180000_add_dpp_state_and_rate_limit_buckets`
5. [ ] **Verify Schema Objects:** Confirm `system_settings`, `admin_audit_logs`, `roles`, `attempt_questions` (`question_snapshot`, `snapshot_version`), `chapter_topics`, `student_dpp_states`, and `rate_limit_buckets` exist.

## 3. Private Media Migration
- [ ] **Switch Bucket to Private:** In Supabase Storage, set `question-media` (or `QUESTION_MEDIA_BUCKET`) to **Private** so direct public URLs are blocked.
- [ ] **Canonicalize Legacy Media URLs:** Normalize any legacy `/storage/v1/object/...` URLs stored in `questions` (`question_image_url`, `solution_image_url`), `question_options` (`image_url`), `attempt_questions.question_snapshot`, and `demo_attempt_questions.question_snapshot` to canonical relative storage paths (reference logic in `api/scripts/migrate-question-media-paths.ts`, running a dry-run first before executing).
- [ ] **Verify Authorized Streaming:** Confirm `GET /api/media/question-media` streams authorized images with `Cache-Control: no-store, private` and returns `401`/`403` for anonymous or unauthorized requests.

## 4. OTP Configuration
- [ ] **Signing Secret:** Set `DEMO_OTP_SECRET` (minimum 16 characters, high-entropy random value).
- [ ] **Fail-Closed Default:** By default in `NODE_ENV=production` (or Vercel/Render/Railway/Fly environments), `MockDemoOtpProvider` is disabled (`isAvailable: false`).
- [ ] **Temporary Demo Mode (Optional):** Only if explicitly required for a client demo without SMS, set `DEMO_OTP_PROVIDER=mock`, `DEMO_ALLOW_MOCK_IN_DEPLOYED=true`, and a non-trivial `DEMO_MOCK_OTP`. Remove `DEMO_ALLOW_MOCK_IN_DEPLOYED` as soon as a real SMS provider is wired.
- [ ] **Rate Limits & TTLs:** Set `DEMO_OTP_EXPIRY_SECONDS=300`, `DEMO_OTP_RESEND_COOLDOWN_SECONDS=60`, `DEMO_OTP_MAX_ATTEMPTS=5`, `DEMO_SESSION_TTL_SECONDS=14400`, and `ALLOW_LOCAL_DEMO_FALLBACK=false` on `web/`.

## 5. Required Environment Variables (Safe Placeholders)

### Backend (`api/`)
```env
NODE_ENV=production
PORT=3001
FRONTEND_LOCAL_ORIGIN=http://localhost:3000
FRONTEND_PRODUCTION_ORIGIN=https://<production-domain>

# PostgreSQL / Prisma
DATABASE_URL=postgresql://<user>.<project-ref>:<url-encoded-password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
DIRECT_URL=postgresql://<user>:<url-encoded-password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require
DATABASE_POOL_MAX=5
DATABASE_POOL_MIN=0

# Supabase Auth & Private Storage
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon-or-publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<server-only-service-role-key>
SUPABASE_JWT_AUDIENCE=authenticated
QUESTION_MEDIA_BUCKET=question-media
# Optional (legacy HS256 projects only; prefer Supabase JWKS):
# SUPABASE_JWT_SECRET=<min-32-char-secret>

# Internal BFF <-> API & Rate Limit Secrets
INTERNAL_AUTH_AUDIT_SECRET=<min-32-char-high-entropy-secret>
RATE_LIMIT_HASH_SECRET=<min-16-char-high-entropy-secret>

# Demo Test OTP & Session Configuration
DEMO_OTP_SECRET=<min-16-char-high-entropy-secret>
DEMO_OTP_PROVIDER=mock
# DEMO_ALLOW_MOCK_IN_DEPLOYED=false
DEMO_MOCK_OTP=<6-digit-otp-if-mock-enabled>
DEMO_OTP_EXPIRY_SECONDS=300
DEMO_OTP_RESEND_COOLDOWN_SECONDS=60
DEMO_OTP_MAX_ATTEMPTS=5
DEMO_SESSION_TTL_SECONDS=14400

# Optional Initial Admin Bootstrap (remove or rotate after first bootstrap)
# INITIAL_SUPERADMIN_EMAIL=<super-admin-email>
# INITIAL_SUPERADMIN_PASSWORD=<unique-strong-password>
# INITIAL_SUPERADMIN_DISPLAY_NAME=<super-admin-display-name>
# INITIAL_ADMIN_EMAIL=<admin-email>
# INITIAL_ADMIN_PASSWORD=<different-unique-strong-password>
# INITIAL_ADMIN_DISPLAY_NAME=<admin-display-name>

# Optional NestJS Observe
# OBSERVE_APP_KEY=<observe-app-key>
# OBSERVE_APP_SECRET=<observe-app-secret>
```

### Frontend (`web/`)
```env
API_BASE_URL=https://<api-domain>
NEXT_PUBLIC_API_URL=https://<api-domain>
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
INTERNAL_AUTH_AUDIT_SECRET=<must-match-api-min-32-char-secret>
ALLOW_LOCAL_DEMO_FALLBACK=false
```

## 6. Build & Deployment Sequence
1. Take **Database Backup** (`pg_dump` / Supabase PITR checkpoint).
2. Run **Database Migrations** (`npx prisma migrate deploy` in `api/`).
3. Run **Private Media Path Normalization** and set `question-media` bucket to private.
4. Deploy **Backend (`api/`)**: `npm ci && npm run build && npm run start:prod`.
5. Verify `GET /api/health` returns `200 OK` and DB probe succeeds.
6. Deploy **Frontend (`web/`)**: `npm ci && npm run build && npm run start`.

## 7. Rollback Steps
1. **Application Rollback:** Redeploy the previous known-good `web/` (Vercel) and `api/` (Render/host) build artifacts immediately.
2. **Database Rollback:** Never run `prisma migrate reset` in production. If a schema rollback is required, restore from the pre-deployment `pg_dump` / point-in-time snapshot, or apply a forward-fix migration to revert additive tables/indexes (`student_dpp_states`, `rate_limit_buckets`, `chapter_topics`).
3. **Private Media Rollback:** If rolling back to an application version that does not support `/api/media/question-media`, temporarily restore read policy on `question-media` only for the duration of the rollback, then re-lock to private once fixed.
4. **OTP Rollback:** If `/demo-test` causes issues, unset `DEMO_ALLOW_MOCK_IN_DEPLOYED` (fail closed `503`) without redeploying code.

## 8. Post-Deployment Smoke Tests (Read-Only / Synthetic Test Account)
- [ ] **Auth & Cookies:** Admin login (`/administration`) and student login (`/login`) issue `HttpOnly` session cookies and reject forged/missing tokens (`401`).
- [ ] **Admin:** Overview metrics load; Students directory loads; Curriculum topics, Settings & Roles persist across reload.
- [ ] **Student, DPP & Exam:** Synthetic test student can toggle DPP practiced/bookmark state across reload, start a test, autosave answers, refresh without losing state, submit, and view result respecting `showResultsImmediately`.
- [ ] **Private Media:** Authenticated student/admin sees question images via `/api/media/question-media`; unauthenticated direct requests return `401`.
- [ ] **Demo:** Confirm `/demo-test` either uses configured OTP mode or fails closed (`503`) cleanly without exposing mock OTPs.
- [ ] **Monitoring:** Confirm `AllExceptionsFilter` logs `x-request-id` correlation IDs and zero `5xx` spikes appear.
