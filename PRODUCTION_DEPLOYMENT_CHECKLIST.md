# iSharp Academy — Production Deployment Checklist

**Status:** Pre-Deployment Only — **DO NOT EXECUTE** until isolated PostgreSQL migration, staging E2E, and SMS OTP decisions are resolved.

---

## 1. Pre-Deployment Prerequisites
- [ ] **Isolated PostgreSQL Migration Test Passed:** All 20 migrations executed cleanly on empty DB and synthetic upgrade DB.
- [ ] **Staging Browser E2E Passed:** Login, student dashboard, exam runner (start/autosave/refresh/submit/result), and admin sections verified in Chrome/Edge across mobile (`360px`/`390px`) and desktop (`1440px`).
- [ ] **Demo OTP Decision Resolved:** Either configure an approved production SMS provider in `DemoOtpService` or disable/gate `/demo-test` in the release scope.
- [ ] **Storage Immutability Policy Confirmed:** Ensure Supabase Storage bucket policies prevent silent in-place overwrite of historical `questionImageUrl` assets (or use content-addressed/versioned filenames).

## 2. Database Backup & Migration
- [ ] Take a full point-in-time snapshot / logical backup (`pg_dump`) of the production Supabase PostgreSQL database before running migrations.
- [ ] Verify `DIRECT_URL` points to the direct PostgreSQL connection (not the session/transaction pooler) for DDL execution.
- [ ] Run `npx prisma migrate status` in `api/` to inspect pending migrations.
- [ ] Run `npx prisma migrate deploy` in `api/` (never use `prisma db push` in production).
- [ ] Verify `system_settings`, `admin_audit_logs`, `roles` (`title`, `permissions`, `is_system`), `attempt_questions` (`question_snapshot`, `snapshot_version`), and Phase 4 composite indexes exist.

## 3. Required Environment Variables (Safe Placeholders)

### Backend (`api/`)
```env
NODE_ENV=production
PORT=3001
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
DIRECT_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require
DATABASE_POOL_MAX=5
DATABASE_POOL_MIN=0
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_JWT_SECRET=<min-32-char-secret>
DEMO_OTP_SECRET=<min-16-char-secret>
FRONTEND_LOCAL_ORIGIN=http://localhost:3000
FRONTEND_PRODUCTION_ORIGIN=https://<production-domain>
```

### Frontend (`web/`)
```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
NEXT_PUBLIC_API_URL=https://<api-domain>
NEST_API_URL=https://<api-domain>
```

## 4. Build & Deployment Sequence
1. Deploy **Database Migrations** first (`20261128180000`, `20261128190000`, `20261128200000` are additive and backward-compatible with old application versions).
2. Deploy **Backend (`api/`)**: `npm ci && npm run build && npm run start:prod`.
3. Verify `GET /api/health` returns `200 OK` and DB probe succeeds.
4. Deploy **Frontend (`web/`)**: `npm ci && npm run build && npm run start`.

## 5. Post-Deployment Smoke Tests (Read-Only / Synthetic Test Account)
- [ ] **Auth:** Admin login (`/administration`) and student login (`/login`) issue valid sessions and reject invalid tokens (`401`).
- [ ] **Admin:** Overview metrics load; Students directory loads and `StudentAccessDialog` opens cleanly; Settings & Roles persist across reload.
- [ ] **Student & Exam:** Synthetic test student can start a test, autosave answers, refresh without losing state, submit, and view result respecting `showResultsImmediately`.
- [ ] **Demo:** Confirm `/demo-test` either sends real SMS OTP (if enabled) or fails closed cleanly without exposing mock OTPs.
- [ ] **Monitoring:** Confirm `AllExceptionsFilter` logs `x-request-id` correlation IDs and zero `5xx` spikes appear.
