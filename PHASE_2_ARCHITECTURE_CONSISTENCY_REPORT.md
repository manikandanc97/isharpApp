# iSharp Academy — Phase 2 Enterprise Backend Architecture and API Consistency Report

**Date:** 2026-11-28  
**References:** `APPLICATION_CONSISTENCY_AUDIT.md`, `PHASE_1_REMEDIATION_REPORT.md`, `PHASE_1_VERIFICATION_REPORT.md`, `PHASE_1_6_DATA_INTEGRITY_REPORT.md`  
**Scope:** Phase 2 Backend Architecture, Runtime DTO Validation (`ARCH-001`), Centralized Error Handling, Environment Validation, Next.js Proxy Consistency, Snapshot Hardening, Offline Examination Audit (`FEAT-001`), and Zero-Warning Lint Cleanup.

---

## 1. Executive Summary

Phase 2 standardization is complete across `api/` and `web/`. All unvalidated NestJS controller DTO boundaries now enforce runtime validation using a single shared zero-dependency validation utility, Next.js `/api/exam/*` proxies use a shared error/status normalizer (`503` on network errors, `no-store, private` headers), startup environment validation fails closed on missing production secrets, corrupted snapshots fail closed instead of falling back to master data, and all 13 backend + 12 frontend lint warnings have been resolved (**0 errors, 0 warnings**).

---

## 2. Issue Classification Matrix

| Area / Issue | Classification | Evidence & Notes |
| :--- | :--- | :--- |
| **ARCH-001** (Runtime DTO Validation) | **Fixed and verified** | Shared `request-validation.util.ts` + runtime DTO parsers wired into `TestSeriesController`, `OfflineExaminationController`, `DemoTestController`, `QuestionBankController`, and `ExaminationEngineController`. |
| **Snapshot Regression Protection** | **Fixed and verified** | `resolveSnapshotOrLegacy` throws `InternalServerErrorException` when `snapshotVersion > 0` has a corrupted/missing `questionSnapshot`, restricting fallback strictly to `snapshotVersion === 0` legacy attempts. |
| **Centralized Error Handling & Correlation IDs** | **Fixed and verified** | `AllExceptionsFilter` attaches `x-request-id`, logs correlation IDs without secrets, and maps Prisma `P2023` (invalid UUID) to `400 Bad Request`. |
| **Environment Configuration Validation** | **Fixed and verified** | `validateEnv` wired into `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` in `AppModule`. |
| **Next.js API Integration Consistency** | **Fixed and verified** | `web/lib/api-proxy-response.ts` standardizes `proxyJsonResponse` and `proxyErrorResponse` across `/api/exam/*` routes, preventing `RangeError` on `status: 0`. |
| **Code Quality & Lint Cleanup** | **Fixed and verified** | Resolved all 13 `api/test/*.ts` warnings and all 12 `web/components/**/*.tsx` warnings without disabling any lint rules. |
| **FEAT-001** (Offline Examination Scope) | **Deferred with justification** | Backend audited and secured (`Roles('ADMIN', 'SUPERADMIN')`, runtime DTO validation); frontend UI deferred to Phase 5 feature completeness. |
| **Live PostgreSQL Integration (`test:e2e`)** | **Blocked** | Local PostgreSQL / Docker / WSL unavailable on this host. |

---

## 3. Endpoint Authorization Matrix

| Route Prefix / Controller | Auth | Allowed Roles | Membership / Ownership |
| :--- | :--- | :--- | :--- |
| `GET /api`, `GET /api/health` | Public | Any | None |
| `GET /api/auth/me` | `AuthGuard` | Any authenticated | Profile resolved by `StudentAccessResolver` |
| `/api/access/*` | `AuthGuard`, `RolesGuard` | Route-specific (`STUDENT`/`ADMIN`/`SUPERADMIN`) | `VerifiedMembershipGuard` on `/api/learning` |
| `/api/profiles/*` | `AuthGuard`, `RolesGuard` | `STUDENT`, `ADMIN`, `SUPERADMIN` | `ProfileAccessGuard` on `:id`; `SUPERADMIN` guard on `SUPERADMIN` role mutations |
| `/api/institution-memberships/*` | `AuthGuard`, `RolesGuard` | `STUDENT` (self) / `ADMIN`, `SUPERADMIN` | Self-membership or admin |
| `/api/student/*` | `AuthGuard`, `RolesGuard`, `VerifiedMembershipGuard` | `STUDENT` | Active verified/paid membership; `studentProfileId` ownership |
| `/api/exam/tests/:testId/start`, `/attempts/*` | `AuthGuard`, `RolesGuard`, `VerifiedMembershipGuard` | `STUDENT`, `ADMIN`, `SUPERADMIN` | `hasStudentLearningAccess` (non-admins) + `assertAttemptOwnership` |
| `/api/exam/admin/*` | `AuthGuard`, `RolesGuard` | `ADMIN`, `SUPERADMIN` | Admin role |
| `/api/admin/*` (`AdminController`, `TestSeriesController`, `DemoTestAdminController`, `OfflineExaminationController`) | `AuthGuard`, `RolesGuard` | `ADMIN`, `SUPERADMIN` (`SUPERADMIN` only for `PATCH settings`, `POST/PATCH/DELETE roles`) | Admin/Superadmin role |
| `/api/admin/questions*`, `/mock-tests*`, `/question-media` | `AuthGuard`, `RolesGuard` | `ADMIN`, `SUPERADMIN`, `QUESTION_MANAGER` | Admin/QM role |
| `/api/demo/*` | Cookie / `x-demo-session-token` (`DemoAccessSession`) | Public (OTP-verified visitor) | `visitorId` ownership; DB revocation on logout |

---

## 4. Runtime Validation & Error-Handling Standards

- **Validation Strategy:** Evaluated `api/package.json` (no `class-validator` or `zod` installed). Adopted a single zero-dependency runtime validation architecture via `api/src/common/utils/request-validation.util.ts` (`assertRecord`, `assertUuid`, `optionalUuid`, `assertString`, `optionalString`, `optionalNullableString`, `assertInt`, `optionalInt`, `optionalBoolean`, `assertEnum`, `optionalEnum`, `optionalIsoDateOrNull`, `parsePaginationQuery`).
- **Controllers Updated:**
  - `TestSeriesController` (`api/src/test-series/dto/test-series.validators.ts`)
  - `OfflineExaminationController` (`api/src/offline-examination/dto/offline-examination.validators.ts`)
  - `DemoTestController` (`api/src/demo-test/dto/demo-test.validators.ts`)
  - `QuestionBankController` (pagination & `chapterId` UUID validation)
  - `ExaminationEngineController` (`examination.dto.ts` from Phase 1)
- **Error Handling (`AllExceptionsFilter`):**
  - `P2002` → `409 Conflict`
  - `P2025` → `404 Not Found`
  - `P2003` / `P2023` → `400 Bad Request`
  - `P1001` / `P1002` / `P1017` → `503 Service Unavailable`
  - Unhandled exceptions → `500 Internal Server Error` with `[reqId=<uuid>]` correlation logging and `x-request-id` response header.

---

## 5. Offline Examination Module Audit (`FEAT-001`)

- **Endpoints:** `POST /api/admin/offline-exams/sessions`, `GET /sessions`, `GET /sessions/:sessionId`, `PATCH /sessions/:sessionId`, `POST /sessions/:sessionId/attendance`, `POST /sessions/:sessionId/enter-answers`.
- **Authorization:** `AuthGuard`, `RolesGuard` (`ADMIN`, `SUPERADMIN`) + Phase 2 runtime DTO validators.
- **Prisma Models:** `OfflineExamSession`, `OfflineStudentAttendance`.
- **Usability:** Backend-only; no frontend UI exists in `web/`. Kept intact and secured; UI implementation deferred to Phase 5.

---

## 6. Exact Changed Files

**Backend (`api/`):**
- `api/src/common/utils/request-validation.util.ts` (new)
- `api/src/common/config/env.validation.ts` (new)
- `api/src/common/filters/http-exception.filter.ts`
- `api/src/common/utils/question-snapshot.util.ts`
- `api/src/app.module.ts`
- `api/src/examination-engine/helpers/attempt-payload.helper.ts`
- `api/src/examination-engine/helpers/test-evaluation.helper.ts`
- `api/src/demo-test/services/demo-evaluation.calculator.ts`
- `api/src/test-series/dto/test-series.validators.ts` (new)
- `api/src/test-series/test-series.controller.ts`
- `api/src/offline-examination/dto/offline-examination.validators.ts` (new)
- `api/src/offline-examination/offline-examination.controller.ts`
- `api/src/demo-test/dto/demo-test.validators.ts` (new)
- `api/src/demo-test/demo-test.controller.ts`
- `api/src/question-bank/question-bank.controller.ts`
- `api/test/http-load-test.ts`, `benchmark-overview-consolidation.ts`, `concurrency-load-test.ts`, `benchmark-suite.ts`, `question-bank-scalability.ts`
- `api/src/phase2-architecture.spec.ts` (new)

**Frontend (`web/`):**
- `web/lib/api-proxy-response.ts` (new)
- `web/app/api/exam/tests/[testId]/start/route.ts`
- `web/app/api/exam/attempts/[attemptId]/route.ts`
- `web/app/api/exam/attempts/[attemptId]/answer/route.ts`
- `web/app/api/exam/attempts/[attemptId]/submit/route.ts`
- `web/app/api/exam/attempts/[attemptId]/result/route.ts`
- `web/components/admin/admin-header.tsx`, `admin-sidebar.tsx`, `courses-section.tsx`
- `web/components/exam-runner/exam-header.tsx`, `exam-modals.tsx`, `exam-palette.tsx`
- `web/components/question-bank/question-bank-list.tsx`, `use-question-bank-filters.ts`
- `web/lib/phase2-proxy.test.ts` (new)

---

## 7. Verification Results (Phase 1.6 Baseline vs Phase 2)

| Check | Phase 1.6 Baseline | Phase 2 Final |
| :--- | :--- | :--- |
| `api` `prisma validate` | Passed | **Passed** |
| `api` `oxlint` | 0 errors, 13 warnings | **0 errors, 0 warnings** |
| `api` `vitest` | 32 files, 239 passed | **33 files, 243 passed** |
| `api` `nest build` | Passed | **Passed** |
| `api` `test:e2e` | Blocked (no test DB) | **Blocked (no test DB)** |
| `web` `tsc --noEmit` | Passed | **Passed** |
| `web` `eslint` | 0 errors, 12 warnings | **0 errors, 0 warnings** (verified via `task-507`) |
| `web` `vitest` | 30 files, 128 passed | **31 files, 130 passed** (verified via `task-507`) |
| `web` `next build` | Passed | **Passed** (verified via `task-507`) |

---

## 8. Remaining Risks, Deferred Decisions & Deployment Prerequisites

- **Blocked Verification:** Real PostgreSQL migration and E2E integration tests remain blocked until a local PostgreSQL 16 / Docker instance is provisioned.
- **Deferred Decisions:** `QB-001` media asset versioning, `OfflineExaminationModule` frontend UI (`FEAT-001`), and `MULTIPLE_CORRECT` scoring policy (`EXAM-005`) remain deferred.
- **Production Prerequisites:** Set `DATABASE_URL`, `SUPABASE_URL`, `DEMO_OTP_SECRET` (min 16 chars), and `FRONTEND_PRODUCTION_ORIGIN` in `api`, apply pending Prisma migrations (`20261128180000` and `20261128190000`), deploy `api`, then deploy `web`.
