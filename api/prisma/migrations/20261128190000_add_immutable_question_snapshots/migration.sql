-- AlterTable: capture immutable marking policy on TestAttempt (backward-compatible default)
ALTER TABLE "test_attempts"
  ADD COLUMN IF NOT EXISTS "has_negative_marking" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: add immutable question snapshot JSONB and version marker on AttemptQuestion
ALTER TABLE "attempt_questions"
  ADD COLUMN IF NOT EXISTS "question_snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "snapshot_version" SMALLINT NOT NULL DEFAULT 0;

-- AlterTable: add immutable question snapshot JSONB and version marker on DemoAttemptQuestion
ALTER TABLE "demo_attempt_questions"
  ADD COLUMN IF NOT EXISTS "question_snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "snapshot_version" SMALLINT NOT NULL DEFAULT 0;
