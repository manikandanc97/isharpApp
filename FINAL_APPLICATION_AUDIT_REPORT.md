# iSharp Academy — Final Independent Application Audit Report (Phase 6)

**Audit Date:** 2026-11-28  
**Scope:** Independent end-to-end verification of `web/` (Next.js 16.4.6), `api/` (NestJS 12.0.1), Prisma 7.10.1, and PostgreSQL/Supabase migration and runtime architecture.  
**Production Readiness Decision:** **NO-GO** (pending isolated PostgreSQL migration/concurrency verification, live browser E2E verification, and production SMS OTP provider integration).

---

## 1. Executive Summary

Across Phases 1–5, all major source-code, authorization, data-integrity, architectural, UI/UX, performance, and feature-completeness remediations were implemented and verified at the static, unit-test, and production-build level:
- **417 unit/contract/source-inspection tests pass** (262 backend across 36 files; 155 frontend across 34 files) with **0 lint errors/warnings** and clean TypeScript, Prisma, NestJS, and Next.js (`55` static pages) builds.
- Critical security controls (`AuthGuard`, `RolesGuard`, `VerifiedMembershipGuard`, `DemoOtpService` fail-closed production check, `validateEnv`, strict CORS origin allowlist) and immutable examination snapshots (`AttemptQuestion.questionSnapshot` / `snapshotVersion`) are in place in source code.

However, **unit tests, lint checks, and production builds alone are insufficient for a `GO` decision**:
1. **Isolated PostgreSQL Verification Blocked:** Neither PostgreSQL (`psql`), Docker, nor an installed WSL distribution exists on this Windows host. All 20 Prisma migrations—including the 3 Phase 1–4 migrations (`20261128180000`, `20261128190000`, `20261128200000`)—and real transactional concurrency/autosave durability have **not** been executed against a live PostgreSQL instance.
2. **Live Browser E2E & Responsive Verification Blocked:** No live API+DB runtime is available to execute Playwright E2E across `360px`–`1920px` viewports.
3. **Demo OTP SMS Provider Missing:** `resolveDemoOtpRuntimeConfig()` in `api/src/demo-test/demo-otp-provider.ts` intentionally disables `MockDemoOtpProvider` in deployed/production environments (`isAvailable = isMockMode`), meaning public demo OTP fails closed (`503`) until a real SMS provider is integrated.

---

## 2. Complete Original Issue Register & Final Status

| ID | Original Defect | Actual Implementation & Source References | Verification Method | Regression Test Evidence | Remaining Limitations | Final Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **EXAM-001** | Examination authorization gaps | `AuthGuard`, `RolesGuard`, `VerifiedMembershipGuard` on `ExaminationEngineController` (`api/src/examination-engine/examination-engine.controller.ts` L25–100); `assertAttemptOwnership` in `AttemptSubmissionService` (L52) | Code inspection + unit specs | `phase1-remediation.spec.ts`, `verified-membership.guard.spec.ts` | Live DB guard queries unexecuted | **Implemented but integration verification blocked** |
| **EXAM-002** | Examination result response contract mismatch | `formatAttemptResultResponse` (`attempt-payload.helper.ts`), `showResultsImmediately` enforcement | Code inspection + contract tests | `phase1-5-verification.test.ts`, `examination-engine.service.spec.ts` | Live E2E payload check blocked | **Implemented but integration verification blocked** |
| **EXAM-003** | Completed attempt refresh behavior | `AttemptSubmissionService.submitAttempt` returns `getAttemptResult` when `SUBMITTED`/`EVALUATED` (`attempt-submission.service.ts` L54–59) | Code inspection + unit specs | `phase1-5-verification.test.ts` | Live browser refresh blocked | **Implemented but integration verification blocked** |
| **EXAM-004** | Atomic submission & answer integrity | `prisma.$transaction` + atomic `updateMany({ where: { id, status: IN_PROGRESS } })` claim (`attempt-submission.service.ts` L130–146); `keepalive: true` + `beforeunload` + `retryFailedSaves()` in `use-exam-autosave.ts` & `production-exam-runner.tsx` | Code inspection + mocked unit specs | `full-180-exam-lifecycle.spec.ts`, `phase4-performance.test.ts` | Real PostgreSQL concurrency race & failure injection unexecuted | **Implemented but integration verification blocked** |
| **EXAM-005** | Question type compatibility & marking | `SINGLE_CORRECT` and `NUMERICAL` supported; `MULTIPLE_CORRECT` excluded from exam delivery; `hasNegativeMarking` snapshotted on `TestAttempt` (`20261128190000` migration) | Code inspection + unit specs | `examination-evaluation.helper.spec.ts`, `phase5-feature-completeness.spec.ts` | `MULTIPLE_CORRECT` exam scoring deferred pending product policy | **Fixed and fully verified** (unit/policy level) |
| **QB-001** | Historical question integrity (mutable master records) | Immutable `question_snapshot` (JSONB) & `snapshot_version` on `attempt_questions` and `demo_attempt_questions` (`20261128190000` migration); fail-closed on corrupted snapshots | Code inspection + unit specs | `phase1-6-snapshots.spec.ts`, `phase2-architecture.spec.ts` | Storage URL mutability risk: overwriting/deleting objects at `questionImageUrl` mutates historical images | **Partially fixed** (DB text/key snapshots immutable; media storage immutability unconfigured) |
| **AUTH-001** | In-memory/ephemeral admin APIs & weak auth | Persistent `system_settings`, `admin_audit_logs`, `roles` metadata (`20261128180000` migration); `@Roles('SUPERADMIN')` on settings/role writes (`admin.controller.ts` L164–201) | Code inspection + unit specs | `admin.service.spec.ts`, `roles-store.test.ts` | Live DB persistence across restart unverified | **Implemented but integration verification blocked** |
| **TEST-001** | Legacy `MockTest` compatibility | Legacy routes isolated; student portal serves `AssessmentTest` / `TestSeries` (`student-portal.controller.ts`) | Code inspection + unit specs | `student-portal.service.spec.ts`, `test-series.service.spec.ts` | Live DB query verification blocked | **Fixed and fully verified** (unit level) |
| **DEMO-001** | OTP & demo session security | HMAC-SHA256 OTP hashing (`demo-otp.service.ts` L81–85), `HttpOnly`/`SameSite=Lax` cookie, rate limiters, `MockDemoOtpProvider` blocked in deployed/prod envs (`demo-otp-provider.ts` L70–71) | Code inspection + unit specs | `demo-otp.service.spec.ts`, `demo-test.service.spec.ts` | No production SMS provider configured (public demo fails closed with `503`) | **Partially fixed** (secure fail-closed; SMS provider pending) |
| **ARCH-001** | Runtime request validation & error hygiene | Runtime validators (`request-validation.util.ts`, DTO parsers), `AllExceptionsFilter` sanitizing Prisma/SQL errors with `x-request-id` | Code inspection + unit specs | `phase2-architecture.spec.ts`, `http-exception.filter.spec.ts` | Live HTTP E2E fuzzing blocked | **Fixed and fully verified** |
| **DB-001** | Connection pool configuration | `databasePoolConfig` (`prisma.service.ts` L41–69): default `max: 5`, `min: 0`, `connectionTimeoutMillis: 15_000`, `idleTimeoutMillis: 30_000`, `maxLifetimeSeconds: 300`, `uselibpqcompat=true` for Supabase | Code inspection + unit specs | `prisma.service.spec.ts` | Optimal `DATABASE_POOL_MAX` not load-tested against live Supabase pooler | **Implemented but integration verification blocked** |
| **FEAT-001** | Offline examination scope | `OfflineExaminationController` (`ADMIN`/`SUPERADMIN` guarded); no frontend UI routes | Code inspection + boundary test | `offline-examination.service.spec.ts`, `phase5-feature-completeness.spec.ts` | Requires product decision (build UI vs deprecate) | **Intentionally deferred** |
| **UI-001** | UI consistency, real analytics, `window.prompt` | Shared `ConfirmDialog`, DB-backed `computeStudentAnalytics`, Phase 5 `StudentAccessDialog` replacing `window.prompt` (`student-access-dialog.tsx`) | Code inspection + Vitest + ESLint | `phase3-ui-consistency.test.ts`, `phase5-feature-completeness.test.ts` | Real browser & responsive (`360px`–`1920px`) visual audit blocked | **Implemented but integration verification blocked** |
| **PERF-001** | Performance & resource usage | Section-scoped lazy loading (`use-admin-dashboard.ts`), `AbortController`, DB aggregates, pagination (`maxLimit = 100`), 4 composite indexes (`20261128200000`) | Code inspection + unit specs | `phase4-performance.spec.ts`, `phase4-performance.test.ts` | `EXPLAIN ANALYZE` and 50–1,000 concurrent user load tests blocked | **Implemented but integration verification blocked** |
| **CONTRACT-001** | API contract & proxy consistency | Standardized `proxyJsonResponse`/`proxyErrorResponse` (`api-proxy-response.ts`), `Cache-Control: no-store, private`, `503` on upstream network failure | Code inspection + unit specs | `phase2-proxy.test.ts`, `phase1-5-verification.test.ts` | End-to-end proxy-to-NestJS integration blocked | **Fixed and fully verified** (unit/contract level) |

---

## 3. Security & Configuration Audit Summary

- **Authentication & Guards:** `AuthGuard` (`api/src/auth/auth.guard.ts`) validates Bearer JWTs via `SupabaseTokenVerifier` (fails closed when `SUPABASE_URL` is missing), resolves active `Profile` (blocks `isActive === false` with `403`), and attaches DB-backed `roles` and `studentAccess`. `RolesGuard` enforces `@Roles(...)`; `VerifiedMembershipGuard` verifies DB `InstitutionMembership` for non-admin users.
- **Admin & Superadmin Boundaries:** `AdminController` requires `ADMIN` or `SUPERADMIN`; settings writes (`PATCH /api/admin/settings`) and role CRUD (`POST/PATCH/DELETE /api/admin/roles`) restrict to `SUPERADMIN`.
- **Environment Validation:** `validateEnv` (`api/src/common/config/env.validation.ts`) requires `DATABASE_URL` (non-test), valid HTTP(S) `SUPABASE_URL` (required in production), and `DEMO_OTP_SECRET` (>=16 chars) or `SUPABASE_JWT_SECRET` (>=32 chars) in production.
- **CORS & Transport:** `createCorsOptions` (`api/src/cors.ts`) restricts origins to `FRONTEND_LOCAL_ORIGIN` and `FRONTEND_PRODUCTION_ORIGIN`. `main.ts` sets `5mb` JSON/urlencoded limits, `30_000ms` `requestTimeout`, and `35_000ms` `headersTimeout`.
- **Dependency Audit (`npm audit --omit=dev`):**
  - `api/`: 3 high-severity transitive findings in `effect <=3.22.0` (via `@prisma/config` -> `prisma@7.10.1`); `npm audit fix --force` would downgrade Prisma to `6.12.0` (breaking change — do **not** run).
  - `web/`: 6 moderate transitive findings in `ts-morph`/`shadcn` and `uuid <11.1.1` (via `exceljs@4.4.0`); `npm audit fix --force` would downgrade `exceljs` to `3.4.0` (breaking change — do **not** run).

---

## 4. Isolated PostgreSQL Resolution Instructions (Windows Host)

Rechecked on 2026-11-28: `C:\Program Files\PostgreSQL`, `C:\Program Files (x86)\PostgreSQL`, `psql`, `docker`, and installed WSL distributions are all absent on this host.

1. **Required Version & Official Windows Installer (Approval Required):**
   - Download the official **PostgreSQL 16.x** Windows x86-64 installer (EnterpriseDB / `postgresql.org`, compatible with Supabase PostgreSQL 15/16).
   - Required components: **PostgreSQL Server**, **pgAdmin 4** (optional), and **Command Line Tools** (`psql`, `pg_dump`).
2. **Create Isolated Test Database:**
   ```sql
   CREATE DATABASE isharp_test;
   ```
3. **Fail-Closed Database Safety Check (`api/scripts/verify-isolated-db.ts`):**
   - Implemented `assertSafeIsolatedDbUrl` and `verifyIsolatedDatabaseConnection` in `api/scripts/verify-isolated-db.ts`.
   - Verifies both the URL (`localhost`/`127.0.0.1`/`::1` and `isharp_test`/`isharp_e2e_test`, rejecting `.supabase.co`/`.pooler.supabase.com`) and the live PostgreSQL server identity (`SELECT current_database(), inet_server_addr()::text, version()`).
4. **Test Environment Configuration (`.env.test`):**
   ```env
   NODE_ENV=test
   DATABASE_URL="postgresql://postgres:<password>@localhost:5432/isharp_test"
   DIRECT_URL="postgresql://postgres:<password>@localhost:5432/isharp_test"
   DATABASE_POOL_MAX=5
   SUPABASE_URL="https://example-test-project.supabase.co"
   DEMO_OTP_SECRET="local-test-demo-otp-secret-min-16-chars"
   ```
5. **Run Safety Check, Migrations & Integration Verification:**
   ```powershell
   Set-Location api
   npx tsx scripts/verify-isolated-db.ts
   npx prisma migrate deploy
   npm run test:e2e
   ```

---

## 5. Production Demo OTP Release Options (Awaiting Product Decision)

The current implementation (`DemoOtpService` + `resolveDemoOtpRuntimeConfig`) fails closed in production/deployed environments (`isMockMode = false`, returning `503 Service Unavailable`). Two release options are prepared for user approval:
- **Option A:** Integrate and verify an approved production SMS OTP provider (e.g., MSG91 / Twilio) so public `/demo-test` OTP verification is live.
- **Option B:** Release the main application with the public demo feature explicitly disabled via a consistent server-side and frontend feature flag (hiding `/demo-test` entry points and returning `403`/`503` consistently on `/api/demo/*`).

---

## 6. Production Readiness Decision

### Decision: **NO-GO**

**Rationale:**
1. **Unverified Live Database Migrations & Concurrency:** 20 Prisma migrations (including 3 new Phase 1–4 migrations) and atomic exam submission/autosave concurrency have not been tested against a real PostgreSQL instance.
2. **Unverified Live Browser & Responsive Behavior:** UI/UX, hydration, Tamil text/image rendering, and `StudentAccessDialog` E2E flows have not been verified in a live browser against a running backend.
3. **Public Demo OTP Blocked in Production:** Without a real SMS OTP provider, `/demo-test` fails closed (`503`).

**Path to `CONDITIONAL GO` / `GO`:** Complete the isolated PostgreSQL migration & concurrency verification, run Playwright E2E smoke tests against staging, and either integrate an approved SMS OTP provider or explicitly disable/hide `/demo-test` for the initial release.
