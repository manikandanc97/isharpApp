-- CreateTable
CREATE TABLE "chapter_topics" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "chapter_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "position" SMALLINT NOT NULL,
    "is_covered" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chapter_topics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chapter_topics_chapter_id_idx" ON "chapter_topics"("chapter_id");

-- CreateIndex
CREATE UNIQUE INDEX "chapter_topics_chapter_id_position_key" ON "chapter_topics"("chapter_id", "position");

-- AddForeignKey
ALTER TABLE "chapter_topics" ADD CONSTRAINT "chapter_topics_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
