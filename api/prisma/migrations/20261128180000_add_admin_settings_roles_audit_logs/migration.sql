-- AlterTable: extend roles with UI metadata and system protection
ALTER TABLE "roles"
  ADD COLUMN IF NOT EXISTS "title" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "permissions" JSONB,
  ADD COLUMN IF NOT EXISTS "is_system" BOOLEAN NOT NULL DEFAULT false;

UPDATE "roles"
SET "is_system" = true
WHERE "name" IN ('SUPERADMIN', 'ADMIN', 'STUDENT');

-- CreateTable: persistent system settings
CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" VARCHAR(32) NOT NULL DEFAULT 'default',
  "institution_name" VARCHAR(200) NOT NULL DEFAULT 'I-SHARP Academy',
  "tagline" VARCHAR(300) NOT NULL DEFAULT 'Premier NEET & Medical Entrance Coaching Centre',
  "support_email" VARCHAR(320) NOT NULL DEFAULT 'support@isharpacademy.in',
  "support_phone" VARCHAR(32) NOT NULL DEFAULT '+91 94440 12345',
  "current_academic_year" VARCHAR(32) NOT NULL DEFAULT '2026-2027',
  "default_test_duration_minutes" SMALLINT NOT NULL DEFAULT 180,
  "default_positive_marks" SMALLINT NOT NULL DEFAULT 4,
  "default_negative_marks" SMALLINT NOT NULL DEFAULT 1,
  "passing_score_percentage" SMALLINT NOT NULL DEFAULT 50,
  "auto_submit_on_timeout" BOOLEAN NOT NULL DEFAULT true,
  "result_release_policy" VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
  "bilingual_default" BOOLEAN NOT NULL DEFAULT true,
  "allow_student_review_after_release" BOOLEAN NOT NULL DEFAULT true,
  "updated_by_id" UUID,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable: persistent admin audit logs
CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_user_id" UUID,
  "actor_email" VARCHAR(320) NOT NULL,
  "actor_role" VARCHAR(50) NOT NULL,
  "action" VARCHAR(80) NOT NULL,
  "module" VARCHAR(50) NOT NULL,
  "target_entity_id" VARCHAR(64),
  "target_entity_name" VARCHAR(200),
  "details" TEXT NOT NULL,
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_module_created_idx" ON "admin_audit_logs"("module", "created_at");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_created_idx" ON "admin_audit_logs"("created_at");
