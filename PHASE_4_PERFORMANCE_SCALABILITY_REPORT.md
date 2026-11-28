# iSharp Academy — Phase 4 Performance, Scalability & Resource Optimization Report

## 1. Executive Summary

Phase 4 targeted backend database efficiency, connection pooling, admin route lazy loading, server-side pagination, student analytics aggregation, exam autosave durability, and API resource limits across `web/` (Next.js 16.4.6) and `api/` (NestJS 12.0.1 + Prisma 7.10.1). All safe static, lint, unit, and production build checks pass with zero errors and zero warnings. Real PostgreSQL execution-plan (`EXPLAIN ANALYZE`) and multi-user concurrency load tests remain blocked because no isolated PostgreSQL/Docker/WSL instance is available on this Windows host.

---

## 2. Original Performance Bottlenecks

| ID | Bottleneck | Classification |
| :--- | :--- | :--- |
| `PERF-001` | `useAdminDashboard` eagerly fetched `overview`, `users`, `internal-students`, and `catalog` on every `/admin/*` route load | **Implemented and unit verified** |
| `DB-001` | `databasePoolConfig` defaulted `DATABASE_POOL_MAX` to `1` and `connectionTimeoutMillis` to `60_000` | **Implemented and unit verified** |
| `PAG-001` | `AdminService.listUsers`, `listInternalStudents`, `listAdminAuditLogs`, and `getAdminResultsOverview` lacked consistent server-side pagination / `listInternalStudents` had no `take` bound | **Implemented and unit verified** |
| `ANA-001` | `computeStudentAnalytics` & `getAdminResultsOverview` loaded up to 50 / 500 full `TestResult` rows into Node memory for averaging | **Implemented and unit verified** |
| `IDX-001` | Missing composite indexes for `questions (is_active, updated_at)`, `test_attempts (student_profile_id, assessment_test_id, status)`, and `test_results` sort keys | **Implemented but database verification blocked** |
| `AUTO-001` | `ProductionExamRunner` did not flush `retryFailedSaves()` prior to `POST /submit`, and `useExamAutosave` lacked `keepalive` + `beforeunload` guard | **Implemented and unit verified** |
| `RES-001` | `api/src/main.ts` relied on default Express body limits and unbounded HTTP server request/header timeouts | **Implemented and unit verified** |

---

## 3. Baseline Measurements (Observed Prior to Phase 4)

- **API Unit Tests:** 34 files, 245 tests passed (`oxlint`: 0 errors, 0 warnings).
- **Web Unit Tests:** 32 files, 132 tests passed (`eslint`: 0 errors, 0 warnings).
- **Admin Shell Waterfall (Static Code Analysis):** Every `/admin/*` page triggered 5 sequential/parallel fetches (`/api/session`, `overview`, `users`, `internal-students`, `catalog`) even for `/admin/question-bank`, `/admin/results`, `/admin/roles`, `/admin/settings`, or `/admin/audit-logs`.
- **Pool Concurrency (Static Code Analysis):** Default `DATABASE_POOL_MAX = 1` serialized all `Promise.all` database queries behind 1 connection.
- **Blocked Measurements:** Live PostgreSQL `EXPLAIN ANALYZE` and 50–1,000 concurrent student load benchmarks could not be executed (no local PostgreSQL/Docker/WSL).

---

## 4. Implemented Optimizations & Classification

- **Admin Lazy Loading (`PERF-001` — Implemented and unit verified):** `useAdminDashboard(activeSection)` now loads only `/api/session` and `overview` on mount. `users` + `internal-students` load only on `section === "students"`; `catalog` loads only on `section === "courses"`, with `AbortController`, `requestSeqRef` stale-response protection, and loaded-ref caching. `OverviewSection` uses `overview.metrics.users` and `overview.metrics.courses` directly.
- **Prisma Pool Tuning (`DB-001` — Implemented and unit verified):** Updated default `DATABASE_POOL_MAX` from `1` to `5` (validated `1..50`) and `connectionTimeoutMillis` from `60_000` to `15_000` in `api/src/prisma/prisma.service.ts`.
- **Server-Side Pagination (`PAG-001` — Implemented and unit verified):** Added validated `page` & `limit` (clamped `1..100`, default `50`) and deterministic `orderBy` to `AdminController` & `AdminService` (`listUsers`, `listInternalStudents`, `listAuditLogs`, `getResultsOverview`), while bounding unpaginated `listInternalStudents` fallback to `take: 200`.
- **Database-Side Aggregation (`ANA-001` — Implemented and unit verified):** `StudentDashboardService.computeStudentAnalytics` and `getAdminResultsOverview` now use `prisma.testResult.aggregate` (`_count`, `_avg`, `_max`) + `prisma.testResult.count` + bounded `take: 10` (student) / paginated `take: limit` (admin) `findMany` with `select` projections.
- **Additive Composite Indexes (`IDX-001` — Implemented but database verification blocked):** Added `questions_active_updated_idx`, `test_attempts_student_test_status_idx`, `test_results_student_calculated_idx`, and `test_results_score_calculated_idx` to `api/prisma/schema.prisma` and `20261128200000_add_performance_indexes/migration.sql`.
- **Exam Autosave Durability (`AUTO-001` — Implemented and unit verified):** Added `keepalive: true`, `inFlightCountRef`, and `beforeunload` warning in `use-exam-autosave.ts`, and awaited `retryFailedSaves()` before `POST /submit` in `production-exam-runner.tsx`.
- **API Resource Limits (`RES-001` — Implemented and unit verified):** Configured `json({ limit: '5mb' })`, `urlencoded({ extended: true, limit: '5mb' })`, `server.requestTimeout = 30_000`, and `server.headersTimeout = 35_000` in `api/src/main.ts`.

---

## 5. Database Query & Index Details

| Area | Before | After |
| :--- | :--- | :--- |
| `computeStudentAnalytics` | `testAttempt.count` + `testResult.findMany(take: 50, include)` | `testAttempt.count` + `testResult.aggregate` + `testResult.findMany(take: 10, select)` |
| `getAdminResultsOverview` | `testResult.findMany(take: 500, include)` + JS averages | `testResult.aggregate` + `testResult.count` + `testResult.findMany(skip, take: limit)` |
| `listInternalStudents` | Unbounded `findMany` | Paginated `{ items, total, page, limit, totalPages }` (max 100) or bounded `take: 200` |
| `listQuestions` | `include: { chapter: true, courseSubject: { include: { course: true, subject: true } } }` | Narrowed `select` on `chapter`, `courseSubject`, `course`, `subject` + deterministic `[{ updatedAt: 'desc' }, { id: 'asc' }]` |
| `AttemptLifecycleService.startOrResumeAttempt` | Batched `attemptQuestion.createMany` + `attemptOptionMapping.createMany` (500/batch) | Preserved batched `createMany` + immutable `questionSnapshot` capture |

---

## 6. Connection Pool Recommendations

- **Default NestJS Runtime (`DATABASE_URL` — Supabase Session Pooler):** `DATABASE_POOL_MAX=5`, `DATABASE_POOL_MIN=0`, `connectionTimeoutMillis=15000`, `idleTimeoutMillis=30000`, `maxLifetimeSeconds=300`. With 2–4 NestJS instances behind a load balancer, total pooler connections stay within 10–20, leaving headroom on Supabase Session Pooler plans and keeping `DIRECT_URL` dedicated for Prisma migrations.

---

## 7. Caching, Media & Resource Protection

- **Private Caching Preserved:** `web/lib/api-proxy-response.ts` and `web/app/api/student/dashboard/route.ts` enforce `Cache-Control: no-store, private` on all authenticated/exam/student/admin responses. `AdminService` maintains its 15s/30s in-memory TTL cache for `overview` and `catalog` with explicit invalidation on mutations.
- **Frontend Code Splitting Preserved:** `AdminSectionView` (`web/components/admin-dashboard.tsx`) dynamically imports heavy sections (`TestSeriesSection`, `QuestionBankManager`, `ResultsSection`, `RolesSection`, `SettingsSection`, `AuditLogsSection`), and `QuestionBankManager` dynamically imports `QuestionEditorDialog` and `QuestionImportDialog` (`ssr: false`).
- **Deferred / Recommended:**
  - *Immutable Media Versioning (`Recommended but not implemented`):* Storage object URLs should use content-addressed/versioned keys when replacing question images so historical attempt snapshots remain bit-for-bit immutable.
  - *Distributed Rate Limiting (`Deferred with justification`):* Current rate limiting is process-local; Redis-backed throttling is recommended when scaling beyond 1 API instance.

---

## 8. Exact Changed Files

- `api/src/prisma/prisma.service.ts` & `api/src/prisma/prisma.service.spec.ts`
- `api/prisma/schema.prisma` & `api/prisma/migrations/20261128200000_add_performance_indexes/migration.sql`
- `api/src/admin/admin.controller.ts`, `api/src/admin/admin.service.ts`, `api/src/admin/admin-system.helper.ts`
- `api/src/student-portal/services/student-dashboard.service.ts`
- `api/src/question-bank/question-bank.service.ts`
- `api/src/main.ts`
- `api/src/phase4-performance.spec.ts`
- `web/components/admin/use-admin-dashboard.ts`, `web/components/admin/admin-dashboard-context.tsx`, `web/components/admin/overview-section.tsx`, `web/components/admin-dashboard.tsx`
- `web/components/exam-runner/use-exam-autosave.ts`, `web/components/exam-runner/production-exam-runner.tsx`
- `web/lib/phase4-performance.test.ts`

---

## 9. Before-and-After Measured Verification Results

| Check | Phase 3 Baseline | Phase 4 Final |
| :--- | :--- | :--- |
| `api` `prisma validate` | Passed | **Passed** |
| `api` `prisma generate` | Passed | **Passed (v7.10.1)** |
| `api` `oxlint` | 0 errors, 0 warnings | **0 errors, 0 warnings (173 files)** |
| `api` `vitest` | 34 files, 245 passed | **35 files, 251 passed** |
| `api` `nest build` | Passed | **Passed** |
| `web` `tsc --noEmit` | Passed | **Passed** |
| `web` `eslint` | 0 errors, 0 warnings | **0 errors, 0 warnings** |
| `web` `vitest` | 32 files, 132 passed | **33 files, 134 passed** |
| `web` `next build` | Passed | **Passed (55 static pages)** |

---

## 10. Blocked Verification, Deployment Prerequisites & Rollback

- **Blocked Verification:** Live PostgreSQL `EXPLAIN ANALYZE`, migration application, and 50–1,000 concurrent student load tests (`api/test/concurrency-load-test.ts`, `api/test/http-load-test.ts`) are blocked because no isolated PostgreSQL/Docker/WSL instance is available on this host.
- **Production Deployment Prerequisites:** Apply `20261128200000_add_performance_indexes` via `DIRECT_URL`, verify `DATABASE_POOL_MAX` against the Supabase plan connection limit, and run `api/test/concurrency-load-test.ts` against staging before production rollout.
- **Safe Rollback Strategy:** All schema changes are additive `CREATE INDEX IF NOT EXISTS` statements; `DATABASE_POOL_MAX=1` can be restored via environment variable without code rollback, and frontend/backend pagination changes preserve backward-compatible array defaults when `page`/`limit` are omitted.
