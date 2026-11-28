# Database Migration and Rollback Plan (Phase 6)

**ORM:** Prisma 7.10.1 (`@prisma/adapter-pg` + `pg.Pool`)  
**Target Database:** Supabase PostgreSQL  
**Total Migrations:** 20 (in `api/prisma/migrations/`)

---

## 1. Complete Migration Inventory & Ordering

1. `20261031053951_phase_1_core_schema` — Core profiles, roles, courses, subjects
2. `20261031090000_seed_rbac_roles` — Initial RBAC roles
3. `20261031123000_add_institution_membership_verification` — Membership verification
4. `20261101120000_add_neet_question_bank` — Question bank schema
5. `20261101190000_add_student_access_tiers` — Internal/external access tiers
6. `20261101200000_add_email_roster_onboarding` — Internal student roster
7. `20261101210000_seed_neet_three_subjects` — Physics, Chemistry, Biology seed
8. `20261104130000_use_isa_student_ids` — ISA student ID format
9. `20261109120000_enterprise_student_identity` — Student ID history
10. `20261119100204_enterprise_neet_examination_system` — Assessment tests, attempts, answers, results
11. `20261123100000_add_question_fingerprints` — Duplicate detection fingerprints
12. `20261124130000_add_login_demo_control` — Login demo controls
13. `20261125120000_enterprise_demo_test_system` — Demo test schema
14. `20261125180000_simplify_content_workflows` — Content workflow simplification
15. `20261126102500_add_demo_leads_and_otp_sessions` — Demo leads, OTP challenges, sessions
16. `20261126183000_redesign_category_based_test_series` — Category-based test series
17. `20261127150000_add_justified_fk_and_filter_indexes` — FK & filter indexes
18. `20261128180000_add_admin_settings_roles_audit_logs` *(Phase 1)* — Adds `roles.title`, `roles.permissions`, `roles.is_system` (default `false`, backfills `SUPERADMIN`/`ADMIN`/`STUDENT` to `true`); creates `system_settings` and `admin_audit_logs` with 2 indexes.
19. `20261128190000_add_immutable_question_snapshots` *(Phase 1.6)* — Adds `test_attempts.has_negative_marking` (`NOT NULL DEFAULT true`), `attempt_questions.question_snapshot` (`JSONB` nullable), `attempt_questions.snapshot_version` (`SMALLINT NOT NULL DEFAULT 0`), `demo_attempt_questions.question_snapshot` (`JSONB` nullable), `demo_attempt_questions.snapshot_version` (`SMALLINT NOT NULL DEFAULT 0`).
20. `20261128200000_add_performance_indexes` *(Phase 4)* — Adds 4 composite indexes (`questions_active_updated_idx`, `test_attempts_student_test_status_idx`, `test_results_student_calculated_idx`, `test_results_score_calculated_idx`).

---

## 2. Compatibility & Safety Analysis

- **Additive & Backward-Compatible:** Migrations 18, 19, and 20 use `IF NOT EXISTS`, nullable columns or safe defaults (`DEFAULT true`, `DEFAULT 0`, `DEFAULT false`), and non-destructive `CREATE INDEX IF NOT EXISTS`.
- **Legacy Attempt Preservation:** Existing `attempt_questions` and `demo_attempt_questions` rows default to `snapshot_version = 0` and `question_snapshot = NULL`, keeping legacy attempts cleanly distinguishable from Phase 1.6 immutable snapshots (`snapshot_version >= 1`).
- **Index Locking Note:** Migration `20261128200000` uses standard `CREATE INDEX IF NOT EXISTS` (not `CONCURRENTLY`, because Prisma runs each migration file inside a transaction). On large production tables, run during a low-traffic maintenance window to avoid brief write locks.
- **Verification Status:** `npx prisma validate` and `npx prisma generate` passed; **live PostgreSQL execution (`A` empty DB and `B` synthetic upgrade) remains BLOCKED** due to no local PostgreSQL/Docker/WSL on this host.

---

## 3. Rollback Strategy

If an application regression occurs **after** applying migrations 18–20:
1. **Preferred (Zero-Data-Loss):** Roll back the `api/` and `web/` application deployments first; migrations 18–20 are additive and safe for the prior release to ignore.
2. **Database Rollback (Only if strictly required, after backup):**
   - Drop Phase 4 indexes (`DROP INDEX IF EXISTS ...`).
   - Do **not** drop `question_snapshot` or `admin_audit_logs` if live exams or admin actions occurred post-cutover, as that would destroy audit/snapshot history; restore from the pre-migration `pg_dump` snapshot only if full point-in-time revert is authorized.
