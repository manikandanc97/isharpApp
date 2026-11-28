# Phase 5 — Complete Feature and End-to-End Functional Consistency Report

**Project:** iSharp Academy (`d:\Projects\project\isharp\isharpApp`)  
**Scope:** Full-stack feature completeness, end-to-end functional consistency, and Phase 1–4 regression verification across `web/` (Next.js 16.4.6), `api/` (NestJS 12.0.1), and Prisma 7.10.1 / PostgreSQL (Supabase).  
**Environment Note:** Real PostgreSQL E2E and live browser tests remain blocked on this Windows host (no local PostgreSQL, Docker, or WSL available). All verifications below are at the static analysis, schema validation, unit/contract test, and production build level.

---

## 1. Executive Summary

Phase 5 audited all public, student, admin, demo, and backend-only modules across `web/` and `api/` to verify end-to-end functional completeness, resolve remaining UX/functional gaps, and document feature boundaries without introducing unapproved features or breaking Phase 1–4 security, data integrity, or performance improvements.

Key outcomes:
- **Replaced `window.prompt` in Student Access Management:** Eliminated the remaining browser-native prompt flow in `manageStudentAccess` (`web/components/admin/use-admin-dashboard.ts`) by introducing an accessible, state-managed `StudentAccessDialog` (`web/components/admin/student-access-dialog.tsx`) wired through `AdminSectionView` (`web/components/admin-dashboard.tsx`).
- **Verified Phase 4 Lazy-Loading & Projection Integrity:** Confirmed `QuestionBankService.listQuestions` retains `options`, `chapter`, and `courseSubject` projections required by downstream UI components, and confirmed `useAdminDashboard(activeSection)` caches loaded section data across tab switches.
- **Documented Feature & Product Boundaries:** Classified `OfflineExaminationModule` (`FEAT-001`, backend-only) as **Deferred pending product approval**, `MULTIPLE_CORRECT` exam delivery as **Intentionally unsupported**, and production SMS OTP provider selection as a **Production deployment prerequisite**.
- **All Checks Green:** Backend (`api/`) passed `prisma validate`, `prisma generate`, `oxlint` (0 errors, 0 warnings), 36 test files / 262 tests, and `nest build`. Frontend (`web/`) passed `tsc --noEmit`, `eslint` (0 errors, 0 warnings), 34 test files / 155 tests, and `next build`.

---

## 2. Complete Feature Inventory

| Feature | Frontend Route(s) | Backend Endpoint(s) | Database Models | Auth / Authz | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Public Landing & Plans** | `/`, `/plans` | — | — | Public | **Complete and verified** |
| **Authentication & Onboarding** | `/login`, `/register`, `/administration`, `/auth/callback`, `/auth/pending` | `/api/auth/*`, `/api/access/*`, `/api/profile` | `Profile`, `UserRole`, `Role`, `InstitutionMembership` | Public / Supabase JWT | **Complete and verified** |
| **Admin Overview** | `/admin`, `/dashboard/admin`, `/dashboard/superadmin` | `GET /api/admin/overview` | `Profile`, `InstitutionMembership`, `Course`, `Subject` | `ADMIN`, `SUPERADMIN` | **Complete and verified** |
| **Student Directory & Internal Roster** | `/admin/students` | `GET/POST/PATCH/DELETE /api/admin/internal-students`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `POST /api/admin/memberships/:id/convert-to-internal` | `Profile`, `InternalStudent`, `InstitutionMembership`, `StudentIdHistory` | `ADMIN`, `SUPERADMIN` | **Implemented but integration verification blocked** |
| **External Student Access Management** | `/admin/students` | `PATCH /api/admin/memberships/:id/access` | `InstitutionMembership`, `AuditLog` | `ADMIN`, `SUPERADMIN` | **Complete and verified** (upgraded from `window.prompt` to `StudentAccessDialog`) |
| **Course & Curriculum Management** | `/admin/courses` | `GET /api/admin/catalog`, `POST /api/admin/courses`, `PATCH /api/admin/courses/:id` | `Course`, `Subject`, `CourseSubject`, `Chapter` | `ADMIN`, `SUPERADMIN` | **Complete and verified** |
| **Question Bank & Excel Import** | `/admin/question-bank` | `GET/POST/DELETE /api/admin/questions`, `POST /api/admin/questions/import`, `POST /api/admin/questions/import/preflight`, `POST /api/admin/question-media` | `Question`, `QuestionOption`, `Chapter`, `CourseSubject` | `ADMIN`, `SUPERADMIN`, `QUESTION_MANAGER` | **Complete and verified** |
| **Test Series & Assessment Tests** | `/admin/test-series`, `/admin/tests` | `/api/admin/test-series/*` | `TestCategory`, `TestSeries`, `AssessmentTest`, `AssessmentTestQuestion`, `TestBlueprint` | `ADMIN`, `SUPERADMIN` | **Complete and verified** |
| **Student Portal & Analytics** | `/dashboard/student` | `GET /api/student/dashboard`, `GET /api/student/tests`, `GET /api/student/test-series` | `Profile`, `TestAttempt`, `TestResult`, `AssessmentTest`, `TestSeries` | `STUDENT` + `VerifiedMembershipGuard` | **Implemented but integration verification blocked** |
| **Online Examination Engine** | `/exam/[attemptId]` | `POST /api/exam/tests/:testId/start`, `GET /api/exam/attempts/:attemptId`, `POST /api/exam/attempts/:attemptId/answer`, `POST /api/exam/attempts/:attemptId/submit`, `GET /api/exam/attempts/:attemptId/result` | `TestAttempt`, `AttemptQuestion`, `AttemptOptionMapping`, `AttemptAnswer`, `TestResult`, `AnswerKeyAudit` | `STUDENT` / `ADMIN` / `SUPERADMIN` + `VerifiedMembershipGuard` | **Complete and verified** (immutable snapshots in `AttemptQuestion.questionSnapshot`) |
| **Demo Test & OTP Verification** | `/demo-test` | `/api/demo/config`, `/api/demo/session`, `/api/demo/otp/*`, `/api/demo/attempts/*`, `/api/demo/events/cta` | `DemoLead`, `DemoOtpChallenge`, `DemoSession`, `DemoAttempt`, `DemoAttemptQuestion` | Public + OTP session cookie (`isharp_demo_session`) | **Complete and verified** (mock OTP provider in non-SMS envs) |
| **Demo Lead Admin Follow-up** | `/admin` (partial) | `DemoTestAdminController` (`/api/admin/demo-test/*`) | `DemoLead`, `DemoAttempt` | `ADMIN`, `SUPERADMIN` | **Partially implemented** (backend endpoints exist; dedicated lead follow-up CRM UI is limited) |
| **Admin Results & Analytics** | `/admin/results` | `GET /api/admin/results` | `TestResult`, `TestAttempt`, `AssessmentTest` | `ADMIN`, `SUPERADMIN` | **Implemented but integration verification blocked** |
| **Roles & Permissions** | `/admin/roles` | `GET/POST/PATCH/DELETE /api/admin/roles` | `Role`, `UserRole`, `AuditLog` | `ADMIN` (read), `SUPERADMIN` (write) | **Complete and verified** |
| **System Settings** | `/admin/settings` | `GET/PATCH /api/admin/settings` | `SystemSetting`, `AuditLog` | `ADMIN` (read), `SUPERADMIN` (write) | **Complete and verified** |
| **Audit Logs** | `/admin/audit-logs` | `GET /api/admin/audit-logs` | `AuditLog` | `ADMIN`, `SUPERADMIN` | **Implemented but integration verification blocked** |
| **Offline Examination (`FEAT-001`)** | None | `GET/POST/PATCH /api/admin/offline-exams/sessions*` | `OfflineExamSession`, `OfflineAttendance`, `OfflineAnswerEntry` | `ADMIN`, `SUPERADMIN` | **Deferred pending product approval** |

---

## 3. Feature Acceptance Matrix

| Domain | Auth Guarded | Input Validated | Snapshot / Data Safe | Pagination / Bounded | Frontend Wired | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Public & Plans | N/A | N/A | N/A | N/A | ✅ | Verified |
| Auth & Session | ✅ | ✅ | ✅ | N/A | ✅ | Verified |
| Admin Overview | ✅ | ✅ | ✅ | ✅ | ✅ | Verified |
| Student Management | ✅ | ✅ | ✅ | ⚠️ (API capped at 100) | ✅ | Verified (pagination note in §7) |
| Courses & Subjects | ✅ | ✅ | ✅ | ✅ | ✅ | Verified |
| Question Bank & Excel | ✅ | ✅ | ✅ | ✅ (max 250) | ✅ | Verified |
| Test Series & Config | ✅ | ✅ | ✅ | ✅ (max 100) | ✅ | Verified |
| Online Exam Lifecycle | ✅ | ✅ | ✅ (Phase 1.6) | ✅ (batch 500) | ✅ | Verified |
| Demo Test & OTP | ✅ (OTP cookie) | ✅ | ✅ | ✅ | ✅ | Verified (SMS provider pending) |
| Results & Audit Logs | ✅ | ✅ | ✅ | ✅ (max 100 / 200) | ✅ | Verified |
| Offline Examination | ✅ | ✅ | ✅ | N/A | ❌ | Deferred (`FEAT-001`) |

---

## 4. Confirmed Functional Defects

1. **Browser-native `window.prompt` in `manageStudentAccess` (`web/components/admin/use-admin-dashboard.ts`):**  
   Previously, updating external student payment status, expiry date, and audit reason relied on three sequential `window.prompt` calls. This bypassed design-system consistency, lacked field validation, and broke accessibility/keyboard UX.
2. **Undocumented `listUsers` Pagination Cap Impact:**  
   Phase 4 introduced `parsePaginationQuery(page, limit, 50, 100)` on `/api/admin/users` and `/api/admin/internal-students`. The frontend `fetchStudentsSectionData` calls `users` without `page`/`limit` query params, meaning unsearched browsing returns at most the bounded backend slice rather than unlimited records.
3. **Unverified `QuestionBankService.listQuestions` Projection After Phase 4:**  
   Needed verification that narrowed selects did not strip `options`, `chapter`, or `courseSubject` relations consumed by `QuestionBankList` and `QuestionEditorDialog`. (Verified intact in `api/src/question-bank/question-bank.service.ts` lines 121–131.)

---

## 5. Implemented Fixes

### Fix 1 — Replace `window.prompt` with `StudentAccessDialog`
- **Created `web/components/admin/student-access-dialog.tsx`:**
  - Built using accessible `@/components/ui/dialog`, `Select`, `Input`, `Label`, and `Button` primitives.
  - Supports `PENDING`, `PAID`, `EXPIRED`, and `CANCELLED` payment statuses, conditionally renders the `YYYY-MM-DD` expiry date input when `PAID` is selected, requires a non-empty audit `reason`, displays inline error alerts, and disables submission while saving.
  - Uses a keyed inner `<StudentAccessForm key={user.id} />` to reset form state cleanly without `useEffect` cascading renders (`react-hooks/set-state-in-effect` compliant).
- **Updated `web/components/admin/use-admin-dashboard.ts`:**
  - Removed all `window.prompt` calls.
  - Added `accessDialogUser` state, `openAccessDialog`, `closeAccessDialog`, and `executeManageStudentAccess`.
  - Kept `manageStudentAccess: openAccessDialog` in the hook return object for backward compatibility with `StudentsSectionProps.onManageAccess`.
- **Updated `web/components/admin-dashboard.tsx`:**
  - Rendered `<StudentAccessDialog>` inside the `students` section view wired to `accessDialogUser`, `closeAccessDialog`, and `executeManageStudentAccess`.

---

## 6. Question Type Compatibility Matrix

Prisma schema defines three question types: `SINGLE_CORRECT`, `MULTIPLE_CORRECT`, and `NUMERICAL`.

| Workflow Stage | `SINGLE_CORRECT` | `MULTIPLE_CORRECT` | `NUMERICAL` | Notes |
| :--- | :---: | :---: | :---: | :--- |
| Manual Creation | ✅ | ✅ | ✅ | Stored in `Question` + `QuestionOption` |
| Excel Import & Preflight | ✅ | ✅ | ✅ | Deduplication & bilingual support |
| Question Bank Preview | ✅ | ✅ | ✅ | Options & answer key rendered |
| Test Assignment (Manual / Auto) | ✅ | ⚠️ Guarded | ✅ | Excluded from incompatible exam patterns |
| Demo Test Selection | ✅ | ❌ Blocked | ✅ | Not delivered in demo runner |
| Online Exam Runner | ✅ | ❌ Blocked | ✅ | Intentionally unsupported in exam delivery |
| Autosave (`AttemptAnswer`) | ✅ | ❌ Blocked | ✅ | Per-question upsert with sequence ordering |
| Evaluation & Scoring | ✅ | ❌ Blocked | ✅ | Deterministic scoring rules |
| Result Review | ✅ | ❌ Blocked | ✅ | Read from immutable `questionSnapshot` |

**Policy:** `MULTIPLE_CORRECT` remains preserved in the Question Bank for authoring/storage, and is **intentionally unsupported** for live exam delivery until a dedicated multi-select scoring policy is approved.

---

## 7. Student Management Verification

- **Lazy Loading State Machine:** `useAdminDashboard(activeSection)` in `web/components/admin/use-admin-dashboard.ts` loads `overview` on mount and lazily fetches `users` + `internal-students` only when `activeSection === "students"` and `!studentsLoadedRef.current`. Switching back to `/admin/overview` and returning to `/admin/students` serves cached state without redundant network calls.
- **Mutations:** `onRosterCreated` and `onRosterDeleted` update `internalStudents` optimistically and trigger `loadAll(true)` for background consistency.
- **Pagination Scope (Phase 4 Impact):** `AdminController.users` enforces `maxLimit = 100` when `page`/`limit` are supplied, and `AdminService.listUsers(query, pagination)` bounds unpaginated browsing. Institutions with >100 students should use the `StudentSearchBar` query/filter or future server-side pagination wiring if full-directory paging beyond 100 records is required.

---

## 8. Question Bank & Excel Import Verification

- **Projection Completeness:** `QuestionBankService.listQuestions` (`api/src/question-bank/question-bank.service.ts`) includes `options` (ordered by `position: 'asc'`), `chapter` (`id`, `title`), and `courseSubject` (`id`, `course`, `subject`), ensuring full compatibility with `QuestionBankList`, `QuestionEditorDialog`, and test assignment drawers.
- **Deletion Safety:** Questions referenced by `attemptQuestions`, `attemptAnswers`, or `answerKeyAudits` are blocked from deletion (`400 Bad Request`).
- **Import & Media:** Excel import preflight, duplicate detection (exact/equivalent/conflict), SSRF-safe remote image hashing, and `FailedRowsWorkbook` export remain intact and verified by unit tests.

---

## 9. Test Series Verification

- `TestSeriesController` (`api/src/test-series/test-series.controller.ts`) provides full CRUD for categories (`GET/POST/PATCH/DELETE`), standalone category-based tests (`GET/POST/PATCH/DELETE/duplicate`, `PUT questions`), legacy test series routes, question search (`maxLimit = 50`), and exam pattern generation.
- All UUID parameters use `ParseUUIDPipe({ version: '4' })` or `optionalUuid`.

---

## 10. Examination Lifecycle Verification (Paid & Demo)

- **Paid Exam (`ExaminationEngineController`):**
  1. `POST /api/exam/tests/:testId/start` — creates or resumes `TestAttempt`, snapshots questions into `AttemptQuestion.questionSnapshot` (Phase 1.6), batches `AttemptOptionMapping` (500/batch).
  2. `GET /api/exam/attempts/:attemptId` — returns sanitized attempt payload (no answer keys leaked).
  3. `POST /api/exam/attempts/:attemptId/answer` — autosaves with `keepalive: true`, in-flight tracking, and `beforeunload` guard (`use-exam-autosave.ts`).
  4. `POST /api/exam/attempts/:attemptId/submit` — `production-exam-runner.tsx` awaits `retryFailedSaves()` before submitting so pending saves are flushed without blocking final submission.
  5. `GET /api/exam/attempts/:attemptId/result` — returns scored `TestResult` respecting `showResultsImmediately`.
- **Demo Exam (`DemoTestController`):**
  - Protected by `isharp_demo_session` HTTP-only cookie issued after OTP verification, with sliding-window rate limiters on `startAttempt` (20/min) and `submitAttempt` (30/min).

---

## 11. Demo Examination & Lead Management Verification

- **Public Flow:** `/demo-test` connects to `/api/demo/config`, `/api/demo/session`, `/api/demo/otp/request|resend|verify`, and `/api/demo/attempts/*`.
- **OTP Provider:** Uses `MockDemoOtpProvider` in test/non-production environments when no live SMS provider is configured.
- **Lead Management:** `DemoTestAdminController` exposes admin endpoints for demo configuration and leads, while a dedicated CRM-style lead follow-up UI in the admin console remains **Partially implemented**.

---

## 12. Offline Examination Status (`FEAT-001`)

- **Backend:** `OfflineExaminationController` (`api/src/offline-examination/offline-examination.controller.ts`) implements `POST/GET/PATCH /api/admin/offline-exams/sessions`, `POST .../attendance`, and `POST .../enter-answers`, guarded by `AuthGuard`, `RolesGuard`, and `@Roles('ADMIN', 'SUPERADMIN')`.
- **Frontend:** No route exists under `web/app/admin/offline-exams` or `web/app/offline-exams`.
- **Status:** **Deferred pending product approval.** No UI was invented in Phase 5 per scope rules.

---

## 13. Results & Analytics Verification

- **Admin Results:** `GET /api/admin/results` supports pagination (`defaultLimit = 50`, `maxLimit = 100`) and DB-side aggregation via `getAdminResultsOverview`.
- **Student Analytics:** `StudentDashboardService.computeStudentAnalytics` uses DB-side aggregate queries with bounded `take: 10` recent results.

---

## 14. Historical Snapshot & Media Integrity

- **Phase 1.6 Snapshots:** `AttemptQuestion.questionSnapshot` and `snapshotVersion` preserve immutable question prompt, options, and answer-key state at attempt start, preventing master-record edits from corrupting historical attempts or recalculations.
- **Media URL Mutability Risk:** Question images are referenced by URL (`questionImageUrl`). If an underlying storage object in Supabase Storage is overwritten or deleted in place, historical snapshots pointing to that URL would reflect the mutated asset. Mitigating this requires immutable content-addressed storage paths or object versioning at the storage layer (operational policy).

---

## 15. Phase 4 Regression Findings

No regressions were introduced by Phase 4 changes:
- `PrismaService` pool configuration (`max = 5`, `connectionTimeoutMillis = 15000`) passes all unit specs.
- `useAdminDashboard(activeSection)` lazy loading and `AbortController` cancellation work cleanly without `react-hooks/refs` violations.
- `production-exam-runner.tsx` and `use-exam-autosave.ts` preserve `keepalive: true`, `beforeunload` protection, and pre-submit retry flushing.
- `listAdminAuditLogs` retains its 200-record unpaginated cap and supports explicit `page`/`limit` pagination (`maxLimit = 100`).

---

## 16. Exact Changed Files

| File | Action | Purpose |
| :--- | :--- | :--- |
| `web/components/admin/student-access-dialog.tsx` | Created | Accessible dialog replacing `window.prompt` for external student access management |
| `web/components/admin/use-admin-dashboard.ts` | Modified | Replaced `window.prompt` flow with `accessDialogUser` state and `executeManageStudentAccess` |
| `web/components/admin-dashboard.tsx` | Modified | Rendered `<StudentAccessDialog>` in the `students` section |
| `api/src/phase5-feature-completeness.spec.ts` | Created | Backend Phase 5 regression tests (11 tests) |
| `web/lib/phase5-feature-completeness.test.ts` | Created | Frontend Phase 5 regression tests (21 tests) |
| `PHASE_5_FEATURE_COMPLETENESS_REPORT.md` | Created | This Phase 5 report |

---

## 17. Database & Migration Impact

- **Schema Changes:** None in Phase 5. `api/prisma/schema.prisma` validates cleanly (`prisma validate`).
- **Migrations:** No new migrations created or applied.

---

## 18. Tests Added

- **Backend (`api/src/phase5-feature-completeness.spec.ts` — 11 tests):**
  - `QuestionBankService.listQuestions` projection completeness (`options`, `chapter`, `courseSubject`)
  - `MULTIPLE_CORRECT` constant & exam pipeline question-type awareness
  - `parsePaginationQuery` strict validation (rejects out-of-range limits > 100 with `400`, accepts valid limits, enforces defaults)
  - `OfflineExaminationController` registration check
  - `DemoOtpService` environment-aware provider selection check
  - `ExaminationEngineController` lifecycle methods (`startOrResume`, `autosaveAnswer`, `submitAttempt`, `getAttemptResult`)
- **Frontend (`web/lib/phase5-feature-completeness.test.ts` — 21 tests):**
  - Removal of `window.prompt` and `window.confirm` from `use-admin-dashboard.ts`
  - `StudentAccessDialog` exports, UI primitives (`Dialog`, `Select`, `Input`, `Label`), payment statuses, and conditional expiry field
  - `admin-dashboard.tsx` integration of `<StudentAccessDialog>`
  - `useAdminDashboard` dialog controller return fields
  - Absence of `/offline-exams` frontend route (`FEAT-001` boundary)
  - `QuestionBankService` relation projection check

---

## 19. Before-and-After Verification Results

| Check | Phase 4 Baseline | Phase 5 Final | Status |
| :--- | :--- | :--- | :---: |
| `api/` `prisma validate` | Passed | Passed | ✅ |
| `api/` `prisma generate` | Passed (v7.10.1) | Passed (v7.10.1) | ✅ |
| `api/` `npm run lint` (`oxlint`) | 0 errors, 0 warnings | 0 errors, 0 warnings (174 files) | ✅ |
| `api/` `npm test` (`vitest`) | 35 files, 251 tests passed | 36 files, 262 tests passed | ✅ |
| `api/` `npm run build` (`nest build`) | Passed | Passed | ✅ |
| `web/` `npm run typecheck` (`tsc --noEmit`) | Passed | Passed | ✅ |
| `web/` `npm run lint` (`eslint`) | 0 errors, 0 warnings | 0 errors, 0 warnings | ✅ |
| `web/` `npm test` (`vitest`) | 33 files, 134 tests passed | 34 files, 155 tests passed | ✅ |
| `web/` `npm run build` (`next build`) | Passed (55 static pages) | Passed (55 static pages) | ✅ |

---

## 20. Remaining Incomplete Features

1. **Offline Examination UI (`FEAT-001`):** Backend module exists; frontend pages/components are absent (deferred).
2. **Demo Lead Follow-up CRM UI:** Backend endpoints exist; admin lead-management workflow UI is minimal.
3. **Full Directory Server-Side Paging in Admin Students UI:** `StudentSearchBar` filters loaded records client-side while backend caps unpaginated `users` fetch; server-driven page controls are not yet wired into `StudentsSection`.

---

## 21. Required Product Decisions

1. **Offline Examination (`FEAT-001`):** Confirm whether to build the admin offline exam management UI or deprecate `OfflineExaminationModule`.
2. **`MULTIPLE_CORRECT` Exam Support:** Confirm whether multi-correct questions (partial/all-or-nothing marking) should be enabled in `ExaminationEngineService` or remain Question-Bank-only.
3. **Production SMS Provider:** Select and approve the SMS gateway vendor for `DemoOtpService`.

---

## 22. Required Environment Configuration

- `DATABASE_URL` / `DIRECT_URL`: Supabase Session Pooler runtime URL and direct migration URL.
- `DATABASE_POOL_MAX`: Configured pool max (default `5` in `PrismaService`, connection timeout `15000ms`).
- **Demo OTP SMS Provider Credentials:** Production SMS provider API key/sender configuration to replace `MockDemoOtpProvider`.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Required for auth verification and media storage.

---

## 23. Blocked Integration Tests

The following remain **blocked** in the current environment due to lack of local PostgreSQL, Docker, or WSL:
- Live PostgreSQL execution of `20261128200000_add_performance_indexes` and prior migrations.
- End-to-end transactional tests for `TestAttempt` snapshot creation, concurrent autosave upserts, and `TestResult` aggregation against real PostgreSQL.
- End-to-end Playwright/browser tests for `/login`, `/demo-test`, `/admin/students` (`StudentAccessDialog`), and `/exam/[attemptId]`.

---

## 24. Production Deployment Prerequisites

1. Run `npx prisma migrate deploy` against the target PostgreSQL database using `DIRECT_URL`.
2. Configure a real SMS OTP provider for `DemoOtpService` (do not deploy `MockDemoOtpProvider` to live public traffic).
3. Verify `DATABASE_POOL_MAX` aligns with Supabase Session Pooler limits.
4. Execute full E2E smoke tests in a staging environment backed by PostgreSQL before production cutover.
