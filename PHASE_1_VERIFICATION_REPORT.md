# iSharp Academy — Phase 1.5 Independent Verification and Regression Audit Report

**Verification Date:** 2026-11-28  
**Reference:** `APPLICATION_CONSISTENCY_AUDIT.md`, `PHASE_1_REMEDIATION_REPORT.md`  
**Mode:** Independent adversarial verification + narrowly scoped Phase 1 defect fixes. Phases 2–6 were NOT started.

---

## 1. Environment & Isolated PostgreSQL Detection (Section 2)

- **Windows Host Check:** `psql`, `pg_isready`, `docker`, and `*postgres*` Windows services are **not installed**.
- **WSL Check:** `wsl --list --quiet` exited with code 1 (*"The Windows Subsystem for Linux is not installed"*).
- **Result:** **No local PostgreSQL or Docker runtime is available** on this machine. In strict compliance with safety rules, no migrations, resets, seeds, or integration tests were executed against the remote Supabase production database, and SQLite/mocked Prisma was **not** substituted as proof of PostgreSQL transaction/FK behavior.
- **How to Unblock:** Install **PostgreSQL 16** (or **Docker Desktop** and run `docker run -d --name isharp-test-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=isharp_test -p 5432:5432 postgres:16`), set a local test `DATABASE_URL` in `api/.env.test`, and run:
  ```powershell
  cd api
  npx prisma migrate deploy
  npm run test:e2e
  ```

---

## 2. Requirement-by-Requirement Verification Matrix

| Area / Issue | Verification Classification | Evidence & Notes |
| :--- | :--- | :--- |
| **EXAM-001** (Exam Authorization) | **Implemented but integration verification blocked** | `ExaminationEngineController` (`api/src/examination-engine/examination-engine.controller.ts:34-90`) enforces `AuthGuard`, `RolesGuard`, and `VerifiedMembershipGuard`. `AttemptLifecycleService.startOrResumeAttempt` (`attempt-lifecycle.service.ts:132-134`) enforces `assertStudentLearningAccess(membership)` for non-admins. Live HTTP guard E2E blocked by missing test DB. |
| **QB-001** (Historical Question Integrity) | **Partially implemented** | `persistQuestionRecord` (`api/src/question-bank/question-persistence.helper.ts:319-407`) preserves `QuestionOption.id` via in-place `update` when `AttemptQuestion` or `DemoAttemptQuestion` references exist, and blocks `type`, `numericalAnswer`, option count, and `isCorrect` changes. **Gap:** `AttemptQuestion` has no immutable text/image snapshot columns, so editing `question.textEn`/`textTa`/`questionImageUrl` or `option.textEn`/`textTa`/`imageUrl` in-place still alters displayed text in historical reviews. |
| **EXAM-002** (Post-Submit Contract) | **Fully implemented and verified** | `submitAttempt` (`attempt-submission.service.ts:69-70`) returns `getAttemptResult`, matching `ExamResultPayload` (`web/components/exam-runner/exam.types.ts:101-127`). `ExamResultView` handles both visible and withheld states without crashing. |
| **EXAM-003** (Completed Exam Refresh) | **Fully implemented and verified** | `AttemptLifecycleService.getAttempt` (`attempt-lifecycle.service.ts:341-347`) returns `{ attemptId, testId, status }` without questions when `status !== IN_PROGRESS`. `ExamAttemptPage` (`web/app/exam/[attemptId]/page.tsx:46-64`) transitions to `/result` cleanly. |
| **EXAM-004** (Concurrency, Withheld Results, Answer Validation) | **Implemented but integration verification blocked** | Atomic `updateMany` (`attempt-submission.service.ts:130-141`) verified in unit mocks; **live Postgres concurrency race test blocked**. **Phase 1.5 Fix Applied:** `StudentTestQueryService.getPublishedAssessmentTests` (`student-test-query.service.ts:163-171`) was still leaking `latestResult` (`score`, `percentage`, `accuracy`) when `showResultsImmediately === false`; fixed and regression-tested. |
| **AUTH-001 & CONTRACT-001** (Persistent Admin APIs & Escalation) | **Implemented but integration verification blocked** | Next.js `/api/admin/{settings,roles,roles/[id],audit-logs,results}` are now authenticated proxies to NestJS `AdminController`. **Phase 1.5 Fixes Applied:** Added default RBAC permissions for seeded system roles in `admin-system.helper.ts` (`SCREEN_MODULES` aligned with `web/lib/roles-store.ts`), and wrapped `SUPERADMIN` revocation in `$transaction` + `pg_advisory_xact_lock` in `profiles.service.ts:92-115`. Live Postgres persistence across restarts blocked by missing test DB. |
| **Prisma Migration Safety** (`20261128180000`) | **Implemented but integration verification blocked** | Static inspection + `prisma validate` + `prisma generate` passed. All DDL uses `IF NOT EXISTS` and safe defaults. Fresh & upgrade DB execution blocked by missing local PostgreSQL. |
| **EXAM-005** (Question Types & Dynamic Marking) | **Fully implemented and verified** | `TestQuestionAssignmentService.setTestQuestions` rejects `MULTIPLE_CORRECT`. **Phase 1.5 Fix Applied:** `DemoTestConfigurationService.fetchPoolCandidates` (`demo-test-configuration.service.ts:74`) now also excludes `MULTIPLE_CORRECT` (`type: { not: 'MULTIPLE_CORRECT' }`). Dynamic marking rules render in `MockInstructionsDialog` and `ExamResultView`. |
| **DEMO-001** (Demo OTP & Session Security) | **Fully implemented and verified** | Hardcoded secret fallback removed in deployed envs (`demo-otp.service.ts:54-68`), mock OTP restricted to non-deployed envs (`demo-otp-provider.ts:36-46`), and `logout` revokes `DemoAccessSession.revokedAt` (`demo-test.controller.ts:182-186`). |
| **TEST-001** (Legacy `MockTest` Removal) | **Fully implemented and verified** | Legacy `MockTest` fallback removed from `StudentDashboardService`. **Phase 1.5 Fix Applied:** Removed unused `mockTests` query and variable in `student-dashboard.service.ts:21-22`, eliminating the extra `oxlint` warning. |

---

## 3. Additional Defects Found & Fixed During Phase 1.5

1. **Hidden Result Leak in Student Portal (`api/src/student-portal/services/student-test-query.service.ts:163-171`):**
   - `getPublishedAssessmentTests` returned `latestResult: { score, maxMarks, percentage, accuracy }` even when `t.showResultsImmediately === false`, allowing students to read withheld scores via `/api/student/tests` or `/api/student/dashboard`.
   - **Fix:** Set `latestResult` to `null` when `!t.showResultsImmediately`. Added regression test in `api/src/phase1-remediation.spec.ts`.
2. **Demo Pool `MULTIPLE_CORRECT` Leakage (`api/src/demo-test/demo-test-configuration.service.ts:74`):**
   - `fetchPoolCandidates` did not exclude `MULTIPLE_CORRECT` questions from the demo test pool.
   - **Fix:** Added `type: { not: 'MULTIPLE_CORRECT' }` to the Prisma `where` clause.
3. **Admin Roles Default Permissions & Screen List Mismatch (`api/src/admin/admin-system.helper.ts:37-58, 228-235`):**
   - Existing `roles` rows have `permissions = NULL` after migration, which previously returned `[]` and rendered empty permission matrices in `RolesSection`, and `SCREEN_MODULES` had 9 items vs 8 in `web/lib/roles-store.ts`.
   - **Fix:** Aligned `SCREEN_MODULES` with `web/lib/roles-store.ts` and added `buildDefaultPermissionsForRole(r.name)` fallback when `r.permissions` is null/empty.
4. **Concurrent Last-Superadmin Revocation Guard (`api/src/profiles/profiles.service.ts:92-115`):**
   - Wrapped `SUPERADMIN` revocation in `$transaction` with `pg_advisory_xact_lock(hashtext('role:SUPERADMIN'))` to prevent TOCTOU races.
5. **Unused `mockTests` Query & Lint Warning (`api/src/student-portal/services/student-dashboard.service.ts:21-22`):**
   - Removed the dead `mockTest.findMany` and `mockTest.count` queries left behind after retiring the fallback, restoring `api` lint warnings from 14 back to 13.

---

## 4. Question-Type Compatibility Matrix

| Question Type | Question Bank | Excel Import | Test Assignment | Random Selection | Demo Test | Exam Runner | Evaluation Engine |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `SINGLE_CORRECT` | Supported | Supported | Supported | Supported | Supported | Supported | Supported |
| `NUMERICAL` | Supported | Supported | Supported | Excluded by default | Supported | Supported | Supported |
| `MULTIPLE_CORRECT` | Supported | Supported | **Blocked (400)** | Excluded | **Excluded** | Unsupported | Unsupported |
| `ASSERTION_REASON` / `STATEMENT_BASED` / `MATCH_FOLLOWING` | Schema enum only | Mapped to MCQ | Single-option if 1 correct | Excluded by default | Supported if 1 correct | Single-option | Single-option |

---

## 5. Verification Results Comparison

| Check | Original Baseline | Phase 1 | Phase 1.5 (Final) |
| :--- | :--- | :--- | :--- |
| `api` `prisma validate` | Passed | Passed | **Passed** |
| `api` `oxlint` | 0 errors, 13 warnings | 0 errors, 14 warnings | **0 errors, 13 warnings** |
| `api` `vitest` | 30 files, 224 passed | 31 files, 234 passed | **31 files, 235 passed** |
| `api` `nest build` | Passed | Passed | **Passed** |
| `api` `test:e2e` | Blocked (no test DB) | Blocked (no test DB) | **Blocked (no test DB)** |
| `web` `tsc --noEmit` | Passed | Passed | **Passed** |
| `web` `eslint` | 0 errors, 12 warnings | 0 errors, 12 warnings | **0 errors, 12 warnings** |
| `web` `vitest` | 29 files, 125 passed | 29 files, 125 passed | **30 files, 128 passed** |
| `web` `next build` | Passed | Passed | **Passed** |

---

## 6. Remaining Risks, Product Decisions & Production Prerequisites

### Remaining Risks & Open Decisions
1. **Immutable Question Snapshots (`QB-001`):** Only option IDs and scoring keys are protected; editing question/option text or images on referenced questions still mutates historical review text. A product/schema decision is needed on whether to add immutable `AttemptQuestion` snapshot columns or block all text/image edits on referenced questions.
2. **Admin Exam Access (`EXAM-001`):** `ADMIN`/`SUPERADMIN` currently pass `VerifiedMembershipGuard` and can create `TestAttempt`s under their own `profileId`. Confirm whether admins should be restricted to a dedicated preview mode.
3. **`MULTIPLE_CORRECT` Scoring Policy (`EXAM-005`):** Define all-or-nothing vs partial-credit rules before enabling `MULTIPLE_CORRECT` in exams.

### Safe Production Deployment Order
1. Ensure `DEMO_OTP_SECRET` (or `DEMO_VISITOR_SECRET` / `SUPABASE_JWT_SECRET`) is configured in the `api` environment, and `DEMO_OTP_PROVIDER` is not `mock`.
2. Review and apply `api/prisma/migrations/20261128180000_add_admin_settings_roles_audit_logs/migration.sql` to PostgreSQL **before** rolling out the new `api` container.
3. Deploy `api`, then deploy `web`.

### Recommendation
**Do not claim full production readiness until an isolated PostgreSQL 16 test database is provisioned** to execute `prisma migrate deploy` (fresh + upgrade), `npm run test:e2e`, and real concurrency/FK tests. Once that DB verification passes, it is safe to proceed to Phase 2.
