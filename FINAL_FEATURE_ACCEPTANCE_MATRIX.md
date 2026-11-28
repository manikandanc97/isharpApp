# iSharp Academy — Final Feature Acceptance Matrix (Phase 6)

**Date:** 2026-11-28  
**Legend:** ✅ Implemented & Unit/Build Verified | ⚠️ Implemented, Live DB/Browser Integration Blocked | ❌ Not Implemented / Blocked in Scope

| Feature Area | Route / Endpoint | Auth & Authz | Runtime Validation | Snapshot / Integrity | Pagination / Bounds | Unit / Build | Live DB / Browser | Final Classification |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Public Landing & Plans** | `/`, `/plans` | Public | N/A | N/A | N/A | ✅ | ⚠️ | Implemented; live browser check blocked |
| **Auth, Login, Register, OAuth** | `/login`, `/register`, `/administration`, `/auth/callback`, `/api/auth/*` | Supabase JWT + `AuthGuard` | ✅ | ✅ | N/A | ✅ | ⚠️ | Implemented; live Supabase/browser E2E blocked |
| **Admin Overview** | `/admin`, `GET /api/admin/overview` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | ✅ | ✅ | ⚠️ | Implemented; live DB check blocked |
| **Student Directory & Roster** | `/admin/students`, `/api/admin/users`, `/api/admin/internal-students` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | ✅ (`maxLimit=100` on paged) | ✅ | ⚠️ | Implemented; >100 unsearched paging uses search bar |
| **External Student Access** | `StudentAccessDialog`, `PATCH /api/admin/memberships/:id/access` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ (`AuditLog`) | N/A | ✅ | ⚠️ | Fixed in Phase 5 (`window.prompt` removed); browser interaction blocked |
| **Courses & Curriculum** | `/admin/courses`, `GET/POST/PATCH /api/admin/courses` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | ✅ | ✅ | ⚠️ | Implemented; live DB check blocked |
| **Question Bank & Excel Import** | `/admin/question-bank`, `/api/admin/questions*` | `ADMIN`, `SUPERADMIN`, `QUESTION_MANAGER` | ✅ | ✅ (deletion guarded) | ✅ (`maxLimit=250`) | ✅ | ⚠️ | Implemented; large import proxy/DB stress test blocked |
| **Test Series & Categories** | `/admin/test-series`, `/admin/tests`, `/api/admin/test-series/*` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | ✅ (`maxLimit=100`) | ✅ | ⚠️ | Implemented; live DB check blocked |
| **Student Portal & Analytics** | `/dashboard/student`, `/api/student/*` | `STUDENT` + `VerifiedMembershipGuard` | ✅ | ✅ | ✅ (`take: 10` recent + DB agg) | ✅ | ⚠️ | Implemented; live DB aggregation check blocked |
| **Online Examination Engine** | `/exam/[attemptId]`, `/api/exam/*` | `STUDENT`/`ADMIN`/`SUPERADMIN` + `VerifiedMembershipGuard` | ✅ | ✅ (`questionSnapshot` JSONB) | ✅ (batch `500`) | ✅ | ⚠️ | Implemented; live DB concurrency & browser E2E blocked |
| **Demo Test & OTP** | `/demo-test`, `/api/demo/*` | `isharp_demo_session` cookie | ✅ | ✅ (`DemoAttemptQuestion.questionSnapshot`) | ✅ (rate-limited) | ✅ | ❌ (Prod SMS) | **Blocker for public release:** SMS OTP provider not configured (fails closed `503` in prod) |
| **Demo Lead Admin Follow-up** | `DemoTestAdminController` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | ✅ | ✅ | ⚠️ | **Partially implemented** (CRM follow-up UI minimal) |
| **Admin Results & Audit Logs** | `/admin/results`, `/admin/audit-logs`, `/api/admin/results`, `/api/admin/audit-logs` | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | ✅ (`maxLimit=100` / `200`) | ✅ | ⚠️ | Implemented; live DB check blocked |
| **Roles & System Settings** | `/admin/roles`, `/admin/settings`, `/api/admin/roles*`, `/api/admin/settings` | `ADMIN` (read), `SUPERADMIN` (write) | ✅ | ✅ (`is_system`, last-superadmin guard) | N/A | ✅ | ⚠️ | Implemented; restart persistence check blocked |
| **Offline Examination (`FEAT-001`)** | `/api/admin/offline-exams/sessions*` (no frontend route) | `ADMIN`, `SUPERADMIN` | ✅ | ✅ | N/A | ✅ | N/A | **Intentionally deferred** pending product approval |
| **`MULTIPLE_CORRECT` Exam Delivery** | Question Bank only | N/A | ✅ | ✅ | N/A | ✅ | N/A | **Intentionally unsupported** in exam delivery |
