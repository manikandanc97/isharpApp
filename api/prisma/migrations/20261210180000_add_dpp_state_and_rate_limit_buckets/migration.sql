-- CreateTable
CREATE TABLE "student_dpp_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_profile_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "is_practiced" BOOLEAN NOT NULL DEFAULT false,
    "practiced_at" TIMESTAMPTZ(3),
    "is_bookmarked" BOOLEAN NOT NULL DEFAULT false,
    "bookmarked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_dpp_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "key" VARCHAR(180) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "reset_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "student_dpp_states_student_question_key" ON "student_dpp_states"("student_profile_id", "question_id");

-- CreateIndex
CREATE INDEX "student_dpp_states_student_practiced_idx" ON "student_dpp_states"("student_profile_id", "is_practiced");

-- CreateIndex
CREATE INDEX "student_dpp_states_student_bookmarked_idx" ON "student_dpp_states"("student_profile_id", "is_bookmarked");

-- CreateIndex
CREATE INDEX "student_dpp_states_question_id_idx" ON "student_dpp_states"("question_id");

-- CreateIndex
CREATE INDEX "rate_limit_buckets_reset_at_idx" ON "rate_limit_buckets"("reset_at");

-- AddForeignKey
ALTER TABLE "student_dpp_states" ADD CONSTRAINT "student_dpp_states_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "user_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_dpp_states" ADD CONSTRAINT "student_dpp_states_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
