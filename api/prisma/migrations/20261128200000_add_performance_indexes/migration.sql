-- Additive performance indexes for hot-path queries (Phase 4)
CREATE INDEX IF NOT EXISTS "questions_active_updated_idx"
  ON "questions" ("is_active", "updated_at");

CREATE INDEX IF NOT EXISTS "test_attempts_student_test_status_idx"
  ON "test_attempts" ("student_profile_id", "assessment_test_id", "status");

CREATE INDEX IF NOT EXISTS "test_results_student_calculated_idx"
  ON "test_results" ("student_profile_id", "calculated_at");

CREATE INDEX IF NOT EXISTS "test_results_score_calculated_idx"
  ON "test_results" ("total_marks_scored", "calculated_at");
