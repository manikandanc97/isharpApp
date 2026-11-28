# iSharp Academy — Complete Application Consistency Audit

**Audit Date:** 2026-11-28  
**Scope:** Full-stack audit of `web/` (Next.js 16.4.6, React 19.3.0, Tailwind CSS v4) and `api/` (NestJS 12.0.1, Prisma 7.10.1, PostgreSQL / Supabase).  
**Mode:** Read-only audit-first review. No application source code, database schema, or production data was modified.

---

## 1. Executive Summary & Verification Baseline

Safe static checks, unit tests, and production builds were executed on both applications during this audit:

| Check | Scope | Result | Notes / Evidence |
| :--- | :--- | :--- | :--- |
| `api` Lint (`npm run lint`) | `api/src`, `api/test`, `api/scripts` | **Passed (0 errors, 13 warnings)** | `oxlint --type-aware` across 161 files; all 13 warnings are `no-unused-vars` in `api/test/` |
| `api` Unit/Spec Tests (`npm test`) | `api/src` & `api/test` | **Passed (30 files, 224 tests)** | Mocked/isolated Vitest runs |
| `api` Production Build (`npm run build`) | `prisma generate && nest build` | **Passed** | Prisma Client 7.10.1 generated and NestJS compiled cleanly |
| `api` E2E Suite (`npm run test:e2e`) | `**/*.e2e-spec.ts` | **Blocked** | Requires live isolated test database; not executed against remote/production DB |
| `web` Typecheck (`npm run typecheck`) | `web/` | **Passed** | `tsc --noEmit` exited with code 0 |
| `web` Lint (`npm run lint`) | `web/` | **Passed (0 errors, 12 warnings)** | Unused `_`-prefixed props/variables in 8 files |
| `web` Unit Tests (`npm test`) | `web/` | **Passed (29 files, 125 tests)** | Vitest unit/component tests |
| `web` Production Build (`npm run build`) | `next build` | **Passed** | Next.js 16.4.6 (Turbopack) generated 55 static/dynamic routes |

Despite clean compilation and passing unit tests, end-to-end architectural and contract tracing revealed **4 Critical**, **5 High**, **5 Medium**, and **1 Low** issues across security, examination correctness, data integrity, and frontend/backend contracts.

---

## 2. Consistency Matrix Across Application Modules

| Module | UI / UX | Navigation & URLs | Frontend Arch | Backend Arch | FE-API-DB Contract | DB Integrity | Auth & AuthZ | Overall Classification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Auth & Session** | Consistent | Consistent | Consistent | Consistent | Consistent | Consistent | Minor gaps | **Confirmed Inconsistency** (`AUTH-001` in admin Next.js routes) |
| **Admin: Overview / Students / Courses** | Minor (`window.confirm`) | Consistent | Eager layout fetch | Consistent | Consistent | Consistent | Consistent (NestJS) | **Confirmed Inconsistency** (`UI-001`, `PERF-001`) |
| **Admin: Roles / Settings / Audit Logs / Results** | Consistent | Consistent | Mocked API routes | Disconnected | **Broken** (in-memory) | **Missing** (no DB persistence) | **Critical Gap** (no role check) | **Confirmed Inconsistency** (`AUTH-001`, `CONTRACT-001`) |
| **Question Bank & Import** | Consistent | Consistent | Consistent | Missing global DTO pipe | Consistent | **Critical Risk** (option cascade delete) | Consistent | **Confirmed Inconsistency** (`QB-001`, `ARCH-001`) |
| **Test Series & Categories** | Consistent | Consistent | Consistent | Consistent | Legacy `MockTest` overlap | Consistent | Consistent | **Confirmed Inconsistency** (`TEST-001`) |
| **Examination Engine** | Hardcoded `+4/-1` | Consistent | Consistent | Race condition on submit | **Critical Crash** on submit & refresh bug | Option FK cascade risk | **Critical Gap** (missing membership guard) | **Confirmed Inconsistency** (`EXAM-001`..`005`) |
| **Demo Test & OTP** | Consistent | Consistent | Consistent | Secret fallback & no DB logout | Consistent | Consistent | Medium/High risks | **Confirmed Inconsistency** (`DEMO-001`) |
| **Student Portal** | Uses `recentQuestions` for analytics | Consistent | Consistent | Legacy `MockTest` fallback | Broken when falling back to `MockTest` | Consistent | Consistent (`VerifiedMembershipGuard`) | **Confirmed Inconsistency** (`TEST-001`, `UI-001`) |
| **Offline Examination** | **No UI** | N/A | N/A | Implemented | Backend-only | Consistent | Consistent | **Intentional / Incomplete Feature** (`FEAT-001`) |

---

## 3. Detailed Findings

### Phase 1 Findings — Critical Security, Data Integrity, and Examination Correctness

#### `EXAM-001` — Examination Engine Lacks Membership & Role Authorization Guards
- **Module:** Examination Engine (`api/src/examination-engine`)
- **Severity:** Critical
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/examination-engine/examination-engine.controller.ts:24-78`
  - `api/src/examination-engine/services/attempt-lifecycle.service.ts:102-105`
- **Existing Behaviour:** `ExaminationEngineController` applies only `@UseGuards(AuthGuard)` at the controller level. Student endpoints (`POST /api/exam/tests/:testId/start`, `GET /api/exam/attempts/:attemptId`, `POST /api/exam/attempts/:attemptId/answer`, `POST /api/exam/attempts/:attemptId/submit`, `GET /api/exam/attempts/:attemptId/result`) do not apply `VerifiedMembershipGuard` or `RolesGuard`. Furthermore, `AttemptLifecycleService.startOrResumeAttempt` queries `institutionMembership` with `select: { id: true }` and never invokes `hasStudentLearningAccess`.
- **Expected Behaviour:** Student examination endpoints must enforce `VerifiedMembershipGuard` (matching `StudentPortalController` at `api/src/student-portal/student-portal.controller.ts:10`) so that pending, unpaid, expired, rejected, or revoked students cannot start or take official exams.
- **Root Cause:** `VerifiedMembershipGuard` was applied to `StudentPortalController` and `AccessController`, but omitted from `ExaminationEngineController`.
- **Impact:** Any user with a valid Supabase JWT (including unverified/unpaid external students blocked from `/api/student/tests`) can call `POST /api/exam/tests/:testId/start` directly and take paid examinations.
- **Recommended Fix:** Apply `@UseGuards(AuthGuard, RolesGuard, VerifiedMembershipGuard)` and `@Roles('STUDENT', 'ADMIN', 'SUPERADMIN')` to `ExaminationEngineController` (or student endpoints), and verify `hasStudentLearningAccess` inside `AttemptLifecycleService.startOrResumeAttempt`.
- **Regression Risk:** Low — admins/superadmins are bypassed in `VerifiedMembershipGuard` (`verified-membership.guard.ts:17-19`).
- **Verification Method:** Integration/unit test verifying `403 Forbidden` when an unverified/unpaid student calls `POST /api/exam/tests/:testId/start`.

---

#### `EXAM-002` — Post-Submission Runtime Crash Due to `submitAttempt` / `ExamResultView` Contract Mismatch
- **Module:** Examination Engine (`web` & `api`)
- **Severity:** Critical
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/examination-engine/services/attempt-submission.service.ts:172-189`
  - `web/components/exam-runner/production-exam-runner.tsx:111-121`
  - `web/app/exam/[attemptId]/page.tsx:113-118`
  - `web/components/exam-runner/exam-result-view.tsx:41-46, 66`
- **Existing Behaviour:** `POST /api/exam/attempts/:attemptId/submit` returns `{ attemptId, testId, status, submittedAt, score, maxMarks, percentage, accuracy, correctCount, incorrectCount, unansweredCount, physicsScore, chemistryScore, biologyScore, subjectBreakdown, showResultsImmediately }`. `ProductionExamRunner` passes this response directly to `onSubmitted(data)`, which sets `result` in `ExamAttemptPage` and renders `<ExamResultView result={result} />`. `ExamResultView` immediately accesses `result.test.code`, `result.test.title`, and `result.calculatedAt`, throwing `TypeError: Cannot read properties of undefined (reading 'code')` because `test` is `undefined`.
- **Expected Behaviour:** `POST /api/exam/attempts/:attemptId/submit` and `GET /api/exam/attempts/:attemptId/result` should return a compatible `ExamResultPayload` (or `ProductionExamRunner` should fetch `/api/exam/attempts/:attemptId/result` after submission) when `showResultsImmediately` is `true`, and `ExamResultView` should gracefully handle withheld results when `showResultsImmediately` is `false`.
- **Root Cause:** `evaluateAndFinalizeAttempt` returns a summary object instead of `formatAttemptResultResponse`, while the frontend types both endpoints as `ExamResultPayload`.
- **Impact:** Every student exam submission crashes the result screen on the client.
- **Recommended Fix:** Have `AttemptSubmissionService.submitAttempt` return `this.getAttemptResult(profileId, attemptId)` after finalizing (or return the full `formatAttemptResultResponse` shape, respecting `showResultsImmediately`), and add defensive null checks in `ExamResultView`.
- **Regression Risk:** Low.
- **Verification Method:** End-to-end exam submission test verifying `ExamResultView` renders score, subject breakdown, and question review without runtime errors.

---

#### `QB-001` — Editing or Re-Importing Questions Destroys Historical Exam Option Mappings & Selected Answers
- **Module:** Question Bank & Database Integrity (`api/src/question-bank`, `api/prisma/schema.prisma`)
- **Severity:** Critical
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/question-bank/question-persistence.helper.ts:341-351`
  - `api/src/question-bank/question-bank.service.ts:178-186`
  - `api/prisma/schema.prisma:946-947, 971`
- **Existing Behaviour:** `QuestionBankService.deleteQuestion` blocks deletion if a question has `attemptQuestions > 0 || attemptAnswers > 0 || answerKeyAudits > 0`. However, `persistQuestionRecord` (used for both manual edit and Excel `UPDATE_EXISTING` re-import) unconditionally executes `tx.questionOption.deleteMany({ where: { questionId: question.id } })` and recreates all `QuestionOption` records with new UUIDs. In `schema.prisma`, `AttemptOptionMapping.canonicalOption` has `onDelete: Cascade` and `AttemptAnswer.option` has `onDelete: SetNull`.
- **Expected Behaviour:** Editing a question that has historical exam attempts must preserve existing `QuestionOption` IDs (updating in-place by position/label) or block structural option replacement, so historical `AttemptOptionMapping`, `AttemptAnswer.selectedOptionId`, and `DemoAttemptQuestion.selectedOptionId` remain intact.
- **Root Cause:** `persistQuestionRecord` uses a delete-and-recreate strategy for options without checking `attemptQuestions`/`attemptAnswers` references.
- **Impact:** Editing or re-importing any question used in a past exam silently wipes out student answer selections and option-shuffle mappings for all historical attempts, corrupting result reviews and recalculations.
- **Recommended Fix:** Update existing `QuestionOption` rows in-place by `position` when updating a question, and disallow removing/reordering options if `attemptQuestions` or `demoAttemptQuestions` reference the question (or version questions).
- **Regression Risk:** Medium — requires careful handling of option count changes during question edits.
- **Verification Method:** Integration test: create attempt, submit answer, edit question text/solution, verify `AttemptAnswer.selectedOptionId` and `AttemptOptionMapping` remain intact.

---

#### `AUTH-001` — Four Admin Next.js API Routes Lack Role Authorization and Persist Only In-Memory
- **Module:** Admin Settings, Roles, Audit Logs, Results (`web/app/api/admin/*`)
- **Severity:** Critical
- **Classification:** Confirmed inconsistency
- **Location:**
  - `web/app/api/admin/settings/route.ts:4-48`
  - `web/app/api/admin/roles/route.ts:13-82`
  - `web/app/api/admin/roles/[id]/route.ts:6-72`
  - `web/app/api/admin/audit-logs/route.ts:5-43`
  - `web/app/api/admin/results/route.ts:5-13`
- **Existing Behaviour:** All four Next.js route handlers only check `if (!token)` via `getRequestAccessToken(request)` and never verify whether the token belongs to an `ADMIN` or `SUPERADMIN`. Additionally, all four read/write ephemeral module-level in-memory stores (`let systemSettings`, `rolesStore`, `auditLogsStore`, `calculateResultsOverview()` with `INITIAL_LEADERBOARD = []`) instead of NestJS/PostgreSQL.
- **Expected Behaviour:** Admin endpoints must enforce `ADMIN`/`SUPERADMIN` role checks on the backend (NestJS `RolesGuard`) and persist/query real database records (`TestResult`, `Role`, `UserRole`, audit logs, and system settings).
- **Root Cause:** Prototype/placeholder Next.js API routes were left in place instead of being migrated to NestJS controllers + Prisma models.
- **Impact:** Any authenticated student can call `/api/admin/settings` (`PATCH`), `/api/admin/roles` (`POST/PATCH/DELETE`), or `/api/admin/audit-logs` (`GET/POST`). Admin changes to settings/roles are lost on server restart/cold start, and `/admin/results` always displays empty data (`0` attempts) regardless of real `TestResult` rows in PostgreSQL.
- **Recommended Fix:** Move these endpoints to NestJS controllers guarded by `AuthGuard` + `RolesGuard('ADMIN', 'SUPERADMIN')` backed by PostgreSQL, and proxy the Next.js routes to NestJS (or validate session roles before handling).
- **Regression Risk:** Medium — requires Prisma schema support for system settings and persisted admin audit logs if not already present.
- **Verification Method:** AuthZ test confirming `403 Forbidden` for `STUDENT` tokens; persistence test across server restarts.

---

### Phase 2 Findings — Frontend / Backend / Database Contract Mismatches

#### `EXAM-003` — Refreshing `/exam/[attemptId]` After Submission Renders Exam Runner Instead of Result View
- **Module:** Examination Engine (`web` & `api`)
- **Severity:** High
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/examination-engine/helpers/attempt-payload.helper.ts:80-95`
  - `api/src/examination-engine/services/attempt-lifecycle.service.ts:300-335`
  - `web/app/exam/[attemptId]/page.tsx:46-56`
- **Existing Behaviour:** `ExamAttemptPage` calls `GET /api/exam/attempts/${attemptId}` and checks `if (data.status === "EVALUATED" || data.status === "SUBMITTED" || data.score !== undefined)` to switch to `<ExamResultView>`. However, `AttemptLifecycleService.getAttempt` returns `formatSanitizedAttempt(attempt, attempt.assessmentTest)` for already-evaluated attempts, and `formatSanitizedAttempt` omits both `status` and `score`.
- **Expected Behaviour:** `getAttempt` should include `status: attempt.status` (or return the evaluated result / redirect indicator when `status !== IN_PROGRESS`) so refreshing `/exam/[attemptId]` shows `<ExamResultView>`.
- **Root Cause:** `formatSanitizedAttempt` omitted `attempt.status`, and `getAttempt` did not branch on `SUBMITTED`/`EVALUATED`.
- **Impact:** Refreshing the exam URL after submission loads the interactive exam runner on a closed attempt; any autosave or submit action then fails with `400 Attempt is already submitted or closed`.
- **Recommended Fix:** Include `status: attempt.status` in `formatSanitizedAttempt`, and in `getAttempt` return `{ attemptId: attempt.id, status: attempt.status }` (or the result) when `attempt.status !== IN_PROGRESS`.
- **Regression Risk:** Low.
- **Verification Method:** Refresh `/exam/[attemptId]` after submitting an attempt and confirm `<ExamResultView>` renders.

---

#### `EXAM-004` — Concurrent Submission Race Condition, `showResultsImmediately` Bypass, and Unvalidated `selectedOptionId`
- **Module:** Examination Engine (`api/src/examination-engine`)
- **Severity:** High
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/examination-engine/services/attempt-submission.service.ts:54-70, 128-189`
  - `api/src/examination-engine/services/attempt-lifecycle.service.ts:383-416`
- **Existing Behaviour:**
  1. `submitAttempt` checks `attempt.status` outside `$transaction`, allowing two concurrent `POST /submit` requests to both evaluate and overwrite `testResult`.
  2. `evaluateAndFinalizeAttempt` returns `score`, `correctCount`, `incorrectCount`, `physicsScore`, `chemistryScore`, `biologyScore`, and `subjectBreakdown` in the `submit` response even when `attempt.assessmentTest.showResultsImmediately === false`.
  3. `autosaveAnswer` does not verify that `dto.selectedOptionId` belongs to `dto.questionId` and does not clear `answeredAt` (`answeredAt: dto.selectedOptionId ? now : undefined`) when a student clears their selection.
- **Expected Behaviour:** Submission must use an atomic conditional update (`where: { id, status: IN_PROGRESS }`) inside the transaction; withheld results (`showResultsImmediately === false`) must not expose scores in the `submit` response; `autosaveAnswer` must validate option ownership.
- **Root Cause:** Non-atomic status check and unguarded response projection.
- **Impact:** Duplicate concurrent submissions waste DB transactions and risk inconsistent state; students can read scores from the network response even when `showResultsImmediately` is disabled.
- **Recommended Fix:** Gate `evaluateAndFinalizeAttempt` with an atomic `updateMany` on `status: IN_PROGRESS`, omit score fields when `showResultsImmediately === false`, and validate `selectedOptionId` against `AttemptOptionMapping` / `QuestionOption`.
- **Regression Risk:** Low.
- **Verification Method:** Concurrent `Promise.all` submit test and `showResultsImmediately: false` payload inspection.

---

#### `TEST-001` — Disconnected Legacy `MockTest` Fallback Causes 404 When Starting Tests
- **Module:** Student Portal & Test Management (`api/src/student-portal`, `api/src/question-bank`, `web/components/student`)
- **Severity:** High
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/student-portal/services/student-dashboard.service.ts:76-95, 187-228`
  - `web/components/student/student-mock-instructions-dialog.tsx:57`
  - `web/components/question-bank/mock-tests-builder.tsx:68, 83`
- **Existing Behaviour:** When `publishedAssessmentTests.length === 0`, `StudentDashboardService.getDashboard` falls back to querying legacy `prisma.mockTest` (`mock_tests` table) and maps them into `data.mockTests`. Clicking "Start Test" in `MockInstructionsDialog` calls `POST /api/exam/tests/${mock.id}/start`, which queries `prisma.assessmentTest` and returns `404 Assessment test not found`. Meanwhile, `MockTestsBuilder` in Question Bank still creates legacy `MockTest` records.
- **Expected Behaviour:** Student portal and examination engine should use `AssessmentTest` exclusively (or legacy `MockTest` creation/fallback should be removed).
- **Root Cause:** Partial migration from the legacy `MockTest` model to the `TestSeries` / `AssessmentTest` model.
- **Impact:** Admins creating tests in `MockTestsBuilder` cannot deliver them to students; students seeing fallback `MockTest` cards get a `404` error when starting the exam.
- **Recommended Fix:** Remove the `mockTest` fallback from `StudentDashboardService.getDashboard` and deprecate/remove `MockTestsBuilder` and `/api/admin/mock-tests` (after confirming no production dependency).
- **Regression Risk:** Low — `TestSeries` / `AssessmentTest` is the active system.
- **Verification Method:** Verify `StudentMocksTab` with 0 `AssessmentTest`s shows an empty state rather than broken `MockTest` cards.

---

#### `EXAM-005` — `MULTIPLE_CORRECT` Scoring Unsupported and Marking Scheme Hardcoded in UI
- **Module:** Examination Engine & Student UI
- **Severity:** High
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/examination-engine/examination-evaluation.helper.ts:120-127`
  - `web/components/student/student-mock-instructions-dialog.tsx:129-133`
  - `web/components/exam-runner/exam-result-view.tsx:73-74`
- **Existing Behaviour:** `QuestionBank` allows creating `MULTIPLE_CORRECT` questions (`question-persistence.helper.ts:183-187`), and `TestSelectionEngine` can assign them to tests. However, `evaluateStudentAttempt` only checks a single `canonicalCorrectOptionId` (`selectedOptionId === canonicalCorrectOptionId`) and `AttemptAnswer` only stores a single `selectedOptionId`. Additionally, `MockInstructionsDialog` and `ExamResultView` hardcode `+4 / -1` text regardless of `hasNegativeMarking`, `correctMarks`, or `negativeMarks`.
- **Expected Behaviour:** Either restrict `AssessmentTest` question selection to supported types (`SINGLE_CORRECT`, `NUMERICAL`, etc.) or implement multi-option persistence/scoring; display dynamic marking rules from the test configuration.
- **Root Cause:** Evaluation helper and `AttemptAnswer` schema were built for single-choice/numerical only.
- **Impact:** `MULTIPLE_CORRECT` questions cannot be answered or scored accurately; custom marking schemes display misleading `+4 / -1` instructions.
- **Recommended Fix:** Restrict/validate `MULTIPLE_CORRECT` in `AssessmentTest` assignment until multi-option answers are supported, and render `mock.correctMarks` / `mock.negativeMarks` / `hasNegativeMarking` dynamically in UI.
- **Regression Risk:** Low.
- **Verification Method:** Unit tests for `evaluateStudentAttempt` and UI snapshot/render test with custom marking values.

---

### Phase 3 Findings — Architecture, Demo Test, and Business Logic Consistency

#### `DEMO-001` — Demo OTP Hardcoded Secret Fallback, Unrevoked Logout Sessions, and `NODE_ENV` Guard
- **Module:** Demo Test & OTP (`api/src/demo-test`)
- **Severity:** High
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/demo-test/demo-otp.service.ts:54-61`
  - `api/src/demo-test/demo-otp-provider.ts:36-64`
  - `api/src/demo-test/demo-test.controller.ts:182-186`
- **Existing Behaviour:**
  1. `DemoOtpService.getSigningSecret` falls back to `'isharp-demo-otp-signing-key-2026'` if `DEMO_OTP_SECRET`, `DEMO_VISITOR_SECRET`, and `SUPABASE_JWT_SECRET` are unset.
  2. `DemoTestController.logout` clears the `isharp_demo_session` cookie but does not set `revokedAt` on `DemoAccessSession` in PostgreSQL.
  3. `MockDemoOtpProvider` relies on `process.env.NODE_ENV === 'production'` to disable mock OTP (`123456`).
- **Expected Behaviour:** Fail closed if no signing secret is configured in production; revoke `DemoAccessSession` in DB on logout; require explicit opt-in for mock OTP rather than relying solely on `NODE_ENV`.
- **Root Cause:** Convenience development defaults left in service helpers.
- **Impact:** Weakens OTP hash secrecy if env vars are missing; captured session tokens remain valid after logout; staging/preview deployments without `NODE_ENV=production` expose dummy OTP `123456`.
- **Recommended Fix:** Throw on missing signing secret in production, revoke `DemoAccessSession.revokedAt` on `POST /api/demo/session/logout`, and require `DEMO_OTP_PROVIDER=mock` explicitly (and non-production) for mock OTP.
- **Regression Risk:** Low.
- **Verification Method:** Unit test verifying logout invalidates `resolveSession(token)` and missing secret throws in production.

---

#### `ARCH-001` — No Global `ValidationPipe` in NestJS; Controllers Accept Unvalidated `@Body() body: unknown`
- **Module:** Backend Architecture (`api/src`)
- **Severity:** Medium
- **Classification:** Confirmed inconsistency
- **Location:**
  - `api/src/main.ts:6-14`
  - `api/src/question-bank/question-bank.controller.ts:45-83`
  - `api/src/admin/admin.controller.ts:45-127`
  - `api/src/test-series/test-series.controller.ts:54-305`
  - `api/src/examination-engine/examination-engine.controller.ts:54-93`
- **Existing Behaviour:** `main.ts` does not register a global `ValidationPipe`. Many controllers use `import type { ...Dto }` (erased at runtime) or `@Body() body: unknown` with inconsistent manual validation across services.
- **Expected Behaviour:** Consistent request validation and transformation at the controller/DTO boundary (or standardized schema validation helpers across all modules).
- **Root Cause:** Mix of manual validation helpers (in `question-bank`, `admin`) and TypeScript-only DTO interfaces (in `test-series`, `examination-engine`, `offline-examination`).
- **Impact:** Malformed payloads or unexpected types can reach service/Prisma layers and trigger `500` or `400 P2003` errors instead of clear `400 Bad Request` validation messages.
- **Recommended Fix:** Standardize DTO validation (either via `class-validator` + `ValidationPipe` or shared Zod/type-guard validators) across all controllers.
- **Regression Risk:** Medium — requires ensuring existing frontend payloads match strict DTO rules.
- **Verification Method:** API contract tests sending invalid field types to each controller endpoint.

---

#### `DB-001` — `PrismaService` Defaults `DATABASE_POOL_MAX` to `1`
- **Module:** Database & Configuration (`api/src/prisma`)
- **Severity:** Medium
- **Classification:** Potential risk requiring verification
- **Location:**
  - `api/src/prisma/prisma.service.ts:41-50`
- **Existing Behaviour:** `databasePoolConfig` defaults `DATABASE_POOL_MAX` to `1` when `process.env.DATABASE_POOL_MAX` is unset.
- **Expected Behaviour:** Serverless environments with external poolers (Supabase Transaction Pooler) often use `max = 1`, whereas a persistent NestJS server handling concurrent exam submissions and dashboard queries needs an explicit higher pool size (e.g., `10-20`) configured per environment.
- **Root Cause:** Conservative default for connection-constrained environments.
- **Impact:** If `DATABASE_POOL_MAX` is not explicitly set in production env for the NestJS server, all concurrent DB queries serialize through a single connection, causing `connectionTimeoutMillis` bottlenecks under exam load.
- **Recommended Fix:** Verify production `DATABASE_POOL_MAX` env var is set appropriately for the NestJS deployment topology and document it in `.env.example`.
- **Regression Risk:** Low.
- **Verification Method:** Inspect production deployment environment variables (without printing secrets).

---

#### `FEAT-001` — Offline Examination Module Has Backend Endpoints & Schema But Zero Frontend UI
- **Module:** Offline Examination (`api/src/offline-examination`)
- **Severity:** Medium
- **Classification:** Intentional architectural difference / Incomplete feature
- **Location:**
  - `api/src/offline-examination/offline-examination.controller.ts:25-76`
  - `api/prisma/schema.prisma:1020-1074`
- **Existing Behaviour:** `OfflineExaminationModule` exposes 6 admin endpoints (`/api/admin/offline-exams/sessions/*`), backed by `OfflineExamSession` and `OfflineStudentAttendance`, but no admin or student frontend page references `offline-exams`.
- **Expected Behaviour:** Either expose an admin UI tab under Test Series/Operations or clearly mark the module as API-only/future phase.
- **Root Cause:** Backend was scaffolded ahead of frontend integration.
- **Impact:** Dead/unreachable feature from the user interface.
- **Recommended Fix:** Confirm product priority; either build the admin UI or keep disabled/documented.
- **Regression Risk:** None.
- **Verification Method:** Product owner confirmation.

---

### Phase 4 Findings — UI / UX & Reusable Component Consistency

#### `UI-001` — Native `window.confirm`, Unused Props/Variables, and Misleading Student Analytics Source
- **Module:** Admin UI & Student Portal (`web/components`)
- **Severity:** Medium
- **Classification:** Confirmed inconsistency
- **Location:**
  - `web/components/admin/students-section.tsx:79`
  - `web/components/student/student-analytics-tab.tsx:41-43`
  - `web/components/admin/admin-header.tsx:44`, `admin-sidebar.tsx:32`, `courses-section.tsx:20-21`, `exam-header.tsx:49-53`, `exam-modals.tsx:192`, `exam-palette.tsx:34`, `question-bank-list.tsx:57,67`, `use-question-bank-filters.ts:17`
- **Existing Behaviour:**
  1. `students-section.tsx` uses `window.confirm(...)` for destructive actions while other modules use `Dialog`.
  2. `StudentAnalyticsTab` computes subject distribution from `data.recentQuestions` (which `StudentDashboardService` caps at `take: 12` latest questions) rather than actual student exam/attempt results.
  3. 12 ESLint unused-variable warnings in `web` and 13 in `api/test`.
- **Expected Behaviour:** Consistent `Dialog`-based confirmation for destructive actions; analytics derived from actual `TestResult` / `TestAttempt` history (or clearly labeled as recent question bank sample); zero lint warnings.
- **Root Cause:** Incremental feature additions without a shared confirmation dialog primitive and placeholder analytics wiring.
- **Impact:** Inconsistent UX on student roster deletion; misleading subject distribution chart for students; noisy lint output.
- **Recommended Fix:** Replace `window.confirm` with a reusable `ConfirmDialog` component; wire `StudentAnalyticsTab` to real `TestResult` aggregates; clean up unused variables.
- **Regression Risk:** Low.
- **Verification Method:** `npm run lint` (0 warnings) and manual UI check of student deletion dialog.

---

#### `CONTRACT-001` — `roles/route.ts` Overview Fallback Reads Non-Existent `totalStudents` Field
- **Module:** Admin Roles Proxy (`web/app/api/admin/roles/route.ts`)
- **Severity:** Low
- **Classification:** Confirmed inconsistency
- **Location:**
  - `web/app/api/admin/roles/route.ts:36-42`
  - `api/src/admin/admin.service.ts:122-131`
- **Existing Behaviour:** Fallback in `roles/route.ts` reads `overview?.totalStudents`, while `AdminService.overview()` returns `{ metrics: { users, activeUsers, ... } }`.
- **Expected Behaviour:** Read `overview?.metrics?.users` (or replace the entire in-memory `rolesStore` per `AUTH-001`).
- **Root Cause:** Stale response shape assumption.
- **Impact:** Fallback always sets `STUDENT` count to `0`.
- **Recommended Fix:** Resolve together with `AUTH-001`.
- **Regression Risk:** Low.
- **Verification Method:** Unit test for roles endpoint.

---

### Phase 5 Findings — Performance & Scalability

#### `PERF-001` — Eager Admin Data Fetching on Every `/admin/*` Load & Unpaginated Admin Lists
- **Module:** Admin Dashboard (`web/components/admin`, `api/src/admin`)
- **Severity:** Medium
- **Classification:** Confirmed inconsistency
- **Location:**
  - `web/components/admin/use-admin-dashboard.ts:69-77`
  - `api/src/admin/admin.service.ts:134-160`
- **Existing Behaviour:** `AdminDashboardShell` eagerly fetches `overview`, `users`, `internal-students`, and `catalog` in parallel on mount regardless of which `/admin/*` route is opened, and `AdminService.listUsers` / `listInternalStudents` return unbounded lists without pagination.
- **Expected Behaviour:** Paginate `users` and `internal-students` endpoints and lazy-load section-specific datasets when navigating to `/admin/students` or `/admin/courses`.
- **Root Cause:** Single-page dashboard state hook retained after splitting `/admin/*` into Next.js App Router sub-routes.
- **Impact:** Unnecessary API and DB load on `/admin/question-bank`, `/admin/test-series`, `/admin/settings`, etc., and degrading response times as student count grows.
- **Recommended Fix:** Scope data fetching per route/section (keeping only lightweight session + pending count in the shell) and add `page`/`limit` pagination to `listUsers` and `listInternalStudents`.
- **Regression Risk:** Medium — requires updating `StudentsSection` and `CoursesSection` to manage/trigger their own fetches.
- **Verification Method:** Network waterfall check on `/admin/question-bank` and `/admin/students`.

---

## 4. Prioritized Remediation Plan

### Phase 1: Critical Security, Data Integrity & Examination Correctness
1. **Guard `ExaminationEngineController` (`EXAM-001`):** Add `VerifiedMembershipGuard` and `RolesGuard` to student exam endpoints and validate `hasStudentLearningAccess` in `AttemptLifecycleService.startOrResumeAttempt`.
2. **Fix Post-Submit Crash (`EXAM-002`):** Return the full `ExamResultPayload` from `AttemptSubmissionService.submitAttempt` (respecting `showResultsImmediately`) and guard `ExamResultView` against missing `test` or withheld `review`.
3. **Preserve Historical Options on Question Edit (`QB-001`):** Refactor `persistQuestionRecord` to update `QuestionOption` rows in-place rather than `deleteMany` + `createMany` when the question has existing `AttemptQuestion` / `DemoAttemptQuestion` references.
4. **Secure & Persist Admin Next.js Routes (`AUTH-001`):** Move `/api/admin/settings`, `/api/admin/roles`, `/api/admin/audit-logs`, and `/api/admin/results` to NestJS controllers protected by `AuthGuard` + `RolesGuard('ADMIN', 'SUPERADMIN')` and backed by PostgreSQL.

### Phase 2: Frontend / Backend / Database Contract Mismatches
5. **Fix Exam Refresh Flow (`EXAM-003`):** Include `status` in `formatSanitizedAttempt` and handle `SUBMITTED`/`EVALUATED` attempts cleanly in `getAttempt` and `ExamAttemptPage`.
6. **Harden Submission Concurrency & Option Validation (`EXAM-004`):** Use atomic `updateMany` (`status: IN_PROGRESS`) on submit, strip scores when `showResultsImmediately === false`, and validate `selectedOptionId` ownership in `autosaveAnswer`.
7. **Retire Legacy `MockTest` Fallback (`TEST-001`):** Remove `MockTest` fallback from `StudentDashboardService.getDashboard` and deprecate `MockTestsBuilder`.
8. **Align Question Types & Marking Display (`EXAM-005`):** Restrict or implement `MULTIPLE_CORRECT` evaluation and render dynamic marking rules in `MockInstructionsDialog` and `ExamResultView`.

### Phase 3: Architecture & Business Logic Consistency
9. **Harden Demo OTP Security (`DEMO-001`):** Remove hardcoded signing secret fallback in production, revoke `DemoAccessSession` in DB on logout, and require explicit `DEMO_OTP_PROVIDER=mock` opt-in.
10. **Standardize Backend DTO Validation (`ARCH-001`):** Adopt consistent DTO validation across all NestJS controllers.
11. **Clarify Offline Examination Scope (`FEAT-001`):** Decide whether to build the admin UI for `OfflineExaminationModule` or defer it.

### Phase 4: UI / UX & Reusable Component Consistency
12. **Unify Confirmation Dialogs & Clean Lint Warnings (`UI-001`):** Replace `window.confirm` in `students-section.tsx` with a shared `ConfirmDialog`, connect `StudentAnalyticsTab` to real `TestResult` data, and remove unused variables.

### Phase 5: Performance & Scalability
13. **Lazy-Load Admin Sections & Paginate Student Lists (`PERF-001`):** Decouple `overview`/`users`/`internal-students`/`catalog` fetching from `AdminDashboardShell` and add pagination to `AdminService.listUsers` and `listInternalStudents`.
14. **Verify Production DB Pool Configuration (`DB-001`):** Confirm `DATABASE_POOL_MAX` is tuned for the NestJS deployment environment.

### Phase 6: Regression Testing & Final Verification
15. Run full `api` and `web` typecheck, lint (0 warnings), unit tests, and production builds.
16. Execute `api` e2e suite (`npm run test:e2e`) and Playwright tests against an isolated test database covering:
    - Unverified student blocked from `POST /api/exam/tests/:testId/start` (`403`).
    - Full exam lifecycle: start → autosave → refresh → submit → `ExamResultView` → refresh → `ExamResultView`.
    - Question edit after exam attempt preserves historical `AttemptAnswer` and `AttemptOptionMapping`.
    - Admin role/settings/results/audit-log access denied to `STUDENT` (`403`) and persisted in PostgreSQL.

---

*Awaiting explicit approval before implementing any fixes.*
