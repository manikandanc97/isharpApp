# iSharp Academy — Phase 1.6 Immutable Examination Snapshots & Data Integrity Report

**Date:** 2026-11-28  
**Scope:** Complete resolution of `QB-001` via immutable examination question & option snapshots across `api/` (NestJS + Prisma) and `web/` (Next.js), plus backward-compatible handling for legacy attempts.

---

## 1. Architecture Decision

- **Chosen Pattern:** Per-`AttemptQuestion` and per-`DemoAttemptQuestion` JSONB snapshot (`question_snapshot JSONB`, `snapshot_version SMALLINT DEFAULT 0`) plus `has_negative_marking BOOLEAN DEFAULT true` on `TestAttempt`.
- **Rationale & Trade-offs:**
  - **Zero N+1 queries:** Snapshots are constructed in-memory from the already-loaded test/question graph and persisted in the same `attemptQuestion.createMany` / `demoAttemptQuestion.create` transaction during attempt initialization.
  - **Clean Legacy Distinction:** Existing pre-snapshot rows have `snapshot_version = 0` and `question_snapshot = NULL`, allowing deterministic differentiation (`isLegacyAttempt`, `isSnapshotVerified`) without fabricating historical data.
  - **Media Handling:** Snapshots store the exact captured image URLs (`questionImageUrl`, `solutionImageUrl`, option `imageUrl`) without duplicating binary objects in Supabase Storage.
  - **FK Safety:** `AttemptOptionMapping.canonicalOption` (`ON DELETE CASCADE`) and `AttemptAnswer.option` (`ON DELETE SET NULL`) remain linked to `QuestionOption.id`; therefore `persistQuestionRecord` continues to update referenced `QuestionOption` rows in-place rather than calling `deleteMany`.

---

## 2. Snapshot Schema & Lifecycle

1. **Initialization (Atomic Transaction):**
   - `AttemptLifecycleService.startOrResumeAttempt` (`api/src/examination-engine/services/attempt-lifecycle.service.ts`) and `DemoAttemptService.startAttempt` (`api/src/demo-test/services/demo-attempt.service.ts`) invoke `buildImmutableQuestionSnapshot()` (`api/src/common/utils/question-snapshot.util.ts`) inside `$transaction`.
   - Captures: `snapshotVersion: 1`, `capturedAt`, `questionId`, `externalId`, `type`, `difficulty`, `language`, `subjectCode`, `subjectName`, `chapterId`, `chapterTitle`, `textEn`, `textTa`, `questionImageUrl`, `numericalAnswer`, `solutionEn`, `solutionTa`, `solutionImageUrl`, `correctMarks`, `negativeMarks`, `hasNegativeMarking`, and canonical `options[]` (`id`, `label`, `position`, `textEn`, `textTa`, `imageUrl`, `isCorrect`).
   - Resuming an active attempt never regenerates snapshots.
2. **Delivery (`IN_PROGRESS`):**
   - `formatSanitizedAttempt` (`attempt-payload.helper.ts`) and `buildDemoClientAttemptPayload(isFinished=false)` (`demo-evaluation.calculator.ts`) read question stem, options, and marking from `questionSnapshot` when present and strip `isCorrect`, `numericalAnswer`, `solutionEn`, `solutionTa`, and `solutionImageUrl`.
3. **Evaluation & Recalculation:**
   - `buildAttemptQuestionEvalInputs` (`test-evaluation.helper.ts`), `AttemptSubmissionService`, `ResultRecalculationService`, and `evaluateDemoAttemptQuestions` evaluate against `questionSnapshot` (and `attempt.hasNegativeMarking`) when present.
   - Explicit per-test `auditAnswerKeyChange` (`ANSWER_CHANGE`) updates `questionSnapshot` only for attempts belonging to that audited `assessmentTestId`.
4. **Historical Result Review:**
   - `formatAttemptResultResponse` (`attempt-payload.helper.ts`) and `buildDemoClientAttemptPayload(isFinished=true)` render question text, options, answer keys, and solutions from `questionSnapshot` when present.
   - When `showResultsImmediately === false`, `resultsWithheld: true` and `review: null` are returned with zero snapshot answer keys or solutions.

---

## 3. Historical Attempt Compatibility Strategy (Legacy Attempts)

- **Legacy Attempts (`snapshot_version = 0`, `question_snapshot = NULL`):**
  - Stored `TestResult` scores and `AttemptAnswer` selections are never altered or recalculated automatically.
  - `formatAttemptResultResponse` sets `isLegacyAttempt: true` and `isSnapshotVerified: false` on un-snapshotted review items, falling back to the linked `Question` record without fabricating snapshots.
- **Question Bank Editing & Excel Re-Import (`persistQuestionRecord`):**
  - Queries both total references and legacy un-snapshotted references (`questionSnapshot: { equals: Prisma.DbNull }`).
  - **Legacy-referenced questions:** Retain strict locks on `type`, `numericalAnswer`, option count, and `isCorrect` (directing admins to `AnswerKeyAudit`).
  - **Snapshotted-only questions:** Master edits to text, images, solutions, and `isCorrect` are permitted for **future** attempts, while `QuestionOption.id` is still updated in-place (never `deleteMany`) to protect `AttemptOptionMapping` and `AttemptAnswer` foreign keys.

---

## 4. Prisma Migration & Changed Files

- **Migration:** `api/prisma/migrations/20261128190000_add_immutable_question_snapshots/migration.sql` (strictly additive `ADD COLUMN IF NOT EXISTS` on `test_attempts`, `attempt_questions`, and `demo_attempt_questions`).
- **Storage Overhead:** ~1.5–3 KB JSONB per `AttemptQuestion` / `DemoAttemptQuestion` (~270–540 KB per 180-question attempt).
- **Changed Files:**
  - `api/prisma/schema.prisma`
  - `api/prisma/migrations/20261128190000_add_immutable_question_snapshots/migration.sql`
  - `api/src/common/utils/question-snapshot.util.ts` (new)
  - `api/src/examination-engine/services/attempt-lifecycle.service.ts`
  - `api/src/examination-engine/services/attempt-submission.service.ts`
  - `api/src/examination-engine/services/result-recalculation.service.ts`
  - `api/src/examination-engine/helpers/attempt-payload.helper.ts`
  - `api/src/examination-engine/helpers/test-evaluation.helper.ts`
  - `api/src/demo-test/services/demo-attempt.service.ts`
  - `api/src/demo-test/services/demo-evaluation.calculator.ts`
  - `api/src/question-bank/question-persistence.helper.ts`
  - `api/src/phase1-6-snapshots.spec.ts` (new)

---

## 5. Isolated PostgreSQL Verification & Remaining Blockers

- **Local PostgreSQL / Docker / WSL:** Not installed on this Windows host. **Real PostgreSQL integration, migration execution (`prisma migrate deploy`), and E2E concurrency tests (`npm run test:e2e`) remain blocked.**
- **Windows PostgreSQL 16 Setup Instructions:**
  1. Install PostgreSQL 16 (EDB installer) or Docker Desktop (`docker run -d --name isharp-test-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=isharp_test -p 5432:5432 postgres:16`).
  2. Configure `api/.env.test` with `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/isharp_test?schema=public"`.
  3. Run `cd api; npx prisma migrate deploy; npm run test:e2e`.

---

## 6. Verification Results & Final `QB-001` Classification

- **`api`**: `prisma validate` passed; `oxlint` passed (0 errors, 13 pre-existing warnings in `api/test/`); `vitest` passed (**32 files, 239 tests**, including 4 new suites in `phase1-6-snapshots.spec.ts`); `nest build` passed.
- **`web`**: `tsc --noEmit` passed; `eslint` passed (0 errors, 12 pre-existing warnings); `vitest` passed (**30 files, 128 tests**); `next build` passed.
- **Final `QB-001` Classification:** **Implemented (unit & contract verified; real PostgreSQL integration verification blocked)** — per Section 14 rules, `QB-001` is not marked "fully verified" until real PostgreSQL migration and E2E tests pass against an isolated database.
