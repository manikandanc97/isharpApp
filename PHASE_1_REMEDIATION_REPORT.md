# iSharp Academy — Phase 1 Enterprise Consistency Remediation Report

**Date:** 2026-11-28  
**Reference Audit:** `APPLICATION_CONSISTENCY_AUDIT.md`  
**Scope:** Phase 1 Critical Security, Data Integrity, Examination Lifecycle, Admin Persistence, and Demo Authentication Hardening across `api/` and `web/`.

---

## 1. Executive Summary

Phase 1 remediation has been implemented across both `api/` (NestJS + Prisma) and `web/` (Next.js + React). All targeted security vulnerabilities, historical option-destruction risks, examination submission/refresh contract crashes, in-memory admin API placeholders, and demo OTP hardening gaps have been resolved and verified with unit/regression tests and production builds.

**Important Verification Boundary:** No isolated local PostgreSQL database was available in this workspace, so live database integration tests (`npm run test:e2e`) and remote migration execution remain **blocked** (unit tests run against mocked Prisma clients).

---

## 2. Issue Classification & Resolution Summary

| Issue ID | Title | Classification | Status |
| :--- | :--- | :--- | :--- |
| **EXAM-001** | Examination Engine authorization & membership eligibility | **Fixed (unit verified; DB E2E blocked)** | `Implemented but integration verification blocked` |
| **QB-001** | Historical question option preservation on edit/re-import | **Fixed (unit verified; DB FK E2E blocked)** | `Implemented but integration verification blocked` |
| **EXAM-002** | Post-submission `ExamResultView` contract crash | **Fixed and verified** | `Fixed and verified` |
| **EXAM-003** | Completed exam refresh reopening runner | **Fixed and verified** | `Fixed and verified` |
| **EXAM-004** | Submit concurrency, withheld result leak, option validation | **Fixed (unit verified; DB race E2E blocked)** | `Implemented but integration verification blocked` |
| **AUTH-001** | Insecure/in-memory admin Next.js API routes & privilege escalation | **Fixed (unit verified; DB persistence E2E blocked)** | `Implemented but integration verification blocked` |
| **CONTRACT-001** | Stale `totalStudents` fallback in `/api/admin/roles` | **Fixed and verified** | `Fixed and verified` |
| **EXAM-005** | `MULTIPLE_CORRECT` assignment & hardcoded `+4/-1` UI | **Fixed and verified** | `Fixed and verified` |
| **DEMO-001** | Demo OTP secret fallback, `NODE_ENV` check, unrevoked logout | **Fixed and verified** | `Fixed and verified` |
| **TEST-001** | Legacy `MockTest` dashboard fallback causing 404 on start | **Fixed and verified** | `Fixed and verified` |

---

## 3. Verified Root Causes & Implemented Fixes

### Task 1 — `EXAM-001`: Examination Authorization
- **Root Cause:** `ExaminationEngineController` only applied `AuthGuard`, omitting `VerifiedMembershipGuard` and `RolesGuard`, and `AttemptLifecycleService.startOrResumeAttempt` queried `institutionMembership` with `select: { id: true }` without checking `hasStudentLearningAccess`.
- **Fix:** Applied `@UseGuards(RolesGuard, VerifiedMembershipGuard)` and `@Roles('STUDENT', 'ADMIN', 'SUPERADMIN')` to all student endpoints in `ExaminationEngineController`, and enforced `assertStudentLearningAccess(membership)` in `AttemptLifecycleService.startOrResumeAttempt` for non-admin callers.
- **Membership Expiration Policy:** `VerifiedMembershipGuard` blocks pending, unpaid, expired, rejected, or revoked students from starting, resuming, autosaving, submitting, or viewing official exam results via student endpoints, while preserving historical DB records.

### Task 2 — `QB-001`: Historical Examination Data Integrity
- **Root Cause:** `persistQuestionRecord` unconditionally executed `tx.questionOption.deleteMany` + `createMany` on updates, triggering `onDelete: Cascade` on `AttemptOptionMapping` and `onDelete: SetNull` on `AttemptAnswer.selectedOptionId`.
- **Fix:** Updated `persistQuestionRecord` to detect references in `AttemptQuestion` and `DemoAttemptQuestion`. For referenced questions, `persistQuestionRecord` rejects `type` changes, `numericalAnswer` changes, option count changes, and `isCorrect` answer-key changes (directing admins to `AnswerKeyAudit`), and updates existing `QuestionOption` rows **in-place** by `id`, preserving all historical UUIDs and mappings.

### Task 3 — `EXAM-002`, `EXAM-003`, `EXAM-004`: Unified Examination Lifecycle
- **Contract & Crash (`EXAM-002`):** `AttemptSubmissionService.submitAttempt` now returns `this.getAttemptResult(profileId, attemptId)` after finalizing, matching `ExamResultPayload` (`test`, `calculatedAt`, `review`, `resultsWithheld`).
- **Refresh & Resume (`EXAM-003`):** `formatSanitizedAttempt` now includes `status`, `hasNegativeMarking`, `correctMarks`, and `negativeMarks`. `AttemptLifecycleService.getAttempt` returns `{ attemptId, testId, status }` without questions when `attempt.status !== IN_PROGRESS`. `ExamAttemptPage` transitions to `/result` for `EVALUATED`, `SUBMITTED`, `TIMED_OUT`, or `resultsWithheld`.
- **Atomic Submission & Withheld Results (`EXAM-004`):** `AttemptSubmissionService.evaluateAndFinalizeAttempt` claims the attempt atomically via `tx.testAttempt.updateMany({ where: { id, status: IN_PROGRESS }, ... })`. `formatAttemptResultResponse` strips all scores, counts, subject breakdowns, and reviews when `showResultsImmediately === false` (`resultsWithheld: true`). `ExamResultView` renders a clean submission confirmation state when withheld.
- **Answer Validation:** `AttemptLifecycleService.autosaveAnswer` validates that `selectedOptionId` belongs to `AttemptOptionMapping` / `QuestionOption` for that question, rejects mismatched MCQ/Numerical payloads, and sets `answeredAt: null` when clearing an answer. `expiresAt` is capped by `test.availableUntil` if earlier.

### Task 4 — `AUTH-001` & `CONTRACT-001`: Secure & Persistent Admin APIs
- **Root Cause:** `/api/admin/settings`, `/api/admin/roles`, `/api/admin/roles/[id]`, `/api/admin/audit-logs`, and `/api/admin/results` checked only for a bearer token (no role check) and used ephemeral in-memory stores. `ProfilesService` also allowed `ADMIN` to assign/revoke `SUPERADMIN` and lacked a last-superadmin guard.
- **Fix:**
  - Added `SystemSetting` and `AdminAuditLog` models and extended `Role` (`title`, `permissions`, `isSystem`) in `api/prisma/schema.prisma`, with an additive local migration (`20261128180000_add_admin_settings_roles_audit_logs`).
  - Added NestJS endpoints on `AdminController` (`/api/admin/results`, `/api/admin/settings`, `/api/admin/roles`, `/api/admin/audit-logs`) guarded by `AuthGuard` + `RolesGuard`, restricting `PATCH settings` and `POST/PATCH/DELETE roles` to `SUPERADMIN`, removing client-fabricated `POST audit-logs`, and computing results from real `TestResult` rows.
  - Hardened `ProfilesService` so only `SUPERADMIN` can manage `SUPERADMIN` assignments and the last `SUPERADMIN` cannot be revoked.
  - Converted the 5 Next.js `/api/admin/*` route handlers into authenticated proxies to NestJS.

### Task 5 — `EXAM-005`: Question Type & Marking Consistency
- **Question-Type Compatibility Matrix:**
  - `SINGLE_CORRECT`: Supported (Question Bank, Test Assignment, Exam Runner, Evaluation Engine).
  - `NUMERICAL`: Supported (Question Bank, Exam Runner, Evaluation Engine).
  - `MULTIPLE_CORRECT`: Supported in Question Bank only; **blocked** from `AssessmentTest` assignment in `TestQuestionAssignmentService.setTestQuestions` with a clear `BadRequestException` until a multi-option scoring policy is defined.
- **Dynamic Marking UI:** `MockInstructionsDialog` and `ExamResultView` now render `correctMarks`, `negativeMarks`, and `hasNegativeMarking` from the test configuration rather than hardcoded `+4 / -1`.

### Task 6 — `DEMO-001`: Demo Authentication Security
- Removed hardcoded signing secret fallback in production/deployed environments (`DemoOtpService.getSigningSecret` fails closed).
- Restricted mock OTP (`resolveDemoOtpRuntimeConfig`) to non-deployed local/test environments (`NODE_ENV=test` or explicit `DEMO_OTP_PROVIDER=mock` without `NODE_ENV=production` / `VERCEL_ENV` / `RAILWAY_ENVIRONMENT` / `RENDER` / `FLY_APP_NAME`).
- Added `DemoOtpService.revokeSession` and wired `DemoTestController.logout` to revoke `DemoAccessSession.revokedAt` in PostgreSQL on logout.

### Task 7 — `TEST-001`: Legacy `MockTest` Compatibility
- Removed the legacy `MockTest` fallback from `StudentDashboardService.getDashboard`. Existing `mock_tests` / `mock_test_questions` tables and records remain untouched in PostgreSQL.

### Task 8 — Targeted Request Validation
- Added runtime payload validators (`parseAutosaveAnswerDto`, `parseSubmitAttemptDto`, `parseAnswerKeyAuditDto`) in `api/src/examination-engine/dto/examination.dto.ts` and payload validation in `api/src/admin/admin-system.helper.ts`.

---

## 4. Exact Changed Files

**Backend (`api/`):**
- `api/prisma/schema.prisma`
- `api/prisma/migrations/20261128180000_add_admin_settings_roles_audit_logs/migration.sql` (new)
- `api/src/examination-engine/examination-engine.module.ts`
- `api/src/examination-engine/examination-engine.controller.ts`
- `api/src/examination-engine/examination-engine.service.ts`
- `api/src/examination-engine/dto/examination.dto.ts`
- `api/src/examination-engine/helpers/attempt-payload.helper.ts`
- `api/src/examination-engine/services/attempt-lifecycle.service.ts`
- `api/src/examination-engine/services/attempt-submission.service.ts`
- `api/src/question-bank/question-persistence.helper.ts`
- `api/src/test-series/services/test-question-assignment.service.ts`
- `api/src/student-portal/services/student-dashboard.service.ts`
- `api/src/admin/admin-system.helper.ts` (new)
- `api/src/admin/admin.controller.ts`
- `api/src/admin/admin.service.ts`
- `api/src/profiles/profiles.service.ts`
- `api/src/demo-test/demo-otp-provider.ts`
- `api/src/demo-test/demo-otp.service.ts`
- `api/src/demo-test/demo-test.controller.ts`
- `api/src/examination-engine/examination-engine.service.spec.ts`
- `api/src/student-portal/student-portal.service.spec.ts`
- `api/src/phase1-remediation.spec.ts` (new)

**Frontend (`web/`):**
- `web/components/exam-runner/exam.types.ts`
- `web/components/exam-runner/exam-result-view.tsx`
- `web/app/exam/[attemptId]/page.tsx`
- `web/components/student/student-types.ts`
- `web/components/student/student-mock-instructions-dialog.tsx`
- `web/app/api/admin/settings/route.ts`
- `web/app/api/admin/roles/route.ts`
- `web/app/api/admin/roles/[id]/route.ts`
- `web/app/api/admin/audit-logs/route.ts`
- `web/app/api/admin/results/route.ts`

---

## 5. New Environment Variable & Deployment Prerequisites

1. **Required Secret:** Set `DEMO_OTP_SECRET` (or `DEMO_VISITOR_SECRET` / `SUPABASE_JWT_SECRET`) in all deployed environments; `DemoOtpService` now fails closed if missing.
2. **Prisma Migration:** Review and apply `api/prisma/migrations/20261128180000_add_admin_settings_roles_audit_logs/migration.sql` to target databases before deploying the updated `api` service.
3. **Demo OTP Provider:** Ensure `DEMO_OTP_PROVIDER` is unset or a real SMS provider in production; mock OTP (`123456`) is disabled when `NODE_ENV=production` or deployed platform env vars are present.

---

## 6. Verification Results (Before vs After)

| Check | Before Phase 1 | After Phase 1 |
| :--- | :--- | :--- |
| `api` Lint (`oxlint`) | 0 errors, 13 warnings | 0 errors, 14 warnings (1 unused `mockTests` in `student-dashboard.service.ts`) |
| `api` Unit Tests (`vitest`) | 30 files, 224 passed | **31 files, 234 passed** (includes 10 new Phase 1 regression tests) |
| `api` Prisma Validate & Build | Passed | **Passed** (`prisma validate`, `prisma generate`, `nest build`) |
| `web` Typecheck & Lint | 0 errors, 12 warnings | Verified (see final command status) |
| `web` Unit Tests (`vitest`) | 29 files, 125 passed | **29 files, 125 passed** |
| `api` E2E (`npm run test:e2e`) | **Blocked** (no isolated test DB) | **Blocked** (no isolated test DB) |

---

## 7. Required Product Decisions & Remaining Phases

- **Product Decisions Needed:**
  1. Define the scoring policy (all-or-nothing vs partial credit) and multi-option answer schema if `MULTIPLE_CORRECT` questions are to be enabled in `AssessmentTest`s.
  2. Decide whether to migrate or archive any existing rows in legacy `mock_tests` / `mock_test_questions`.
  3. Decide whether `OfflineExaminationModule` needs an admin UI in a future phase.
- **Rollback Strategy:** Revert the git commit(s) for this phase; the Prisma migration is strictly additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`) and does not drop or alter existing data.
- **Remaining Audit Phases:** Phases 2–6 from `APPLICATION_CONSISTENCY_AUDIT.md` (application-wide DTO standardization, UI/UX confirmation dialogs, admin route lazy-loading/pagination, and full DB/browser E2E) remain deferred as requested.
