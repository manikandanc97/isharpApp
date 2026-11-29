-- Non-destructive additive migration for enhanced audit logging
ALTER TABLE "admin_audit_logs"
  ADD COLUMN IF NOT EXISTS "actor_name" VARCHAR(150),
  ADD COLUMN IF NOT EXISTS "target_entity_type" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "status" VARCHAR(20) NOT NULL DEFAULT 'SUCCESS',
  ADD COLUMN IF NOT EXISTS "previous_values" JSONB,
  ADD COLUMN IF NOT EXISTS "new_values" JSONB,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB,
  ADD COLUMN IF NOT EXISTS "request_id" VARCHAR(64);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_action_created_idx"
  ON "admin_audit_logs"("action", "created_at");

CREATE INDEX IF NOT EXISTS "admin_audit_logs_actor_created_idx"
  ON "admin_audit_logs"("actor_user_id", "created_at");

CREATE INDEX IF NOT EXISTS "admin_audit_logs_target_idx"
  ON "admin_audit_logs"("target_entity_type", "target_entity_id");
