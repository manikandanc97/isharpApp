import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMediaPathMigration } from '../scripts/migrate-question-media-paths.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { databasePoolConfig } from '../src/prisma/prisma.service.js';
import { QuestionMediaAccessService } from '../src/question-bank/question-media-access.service.js';
import {
  deletePrivateQuestionMedia,
  fetchPrivateQuestionMedia,
  uploadQuestionImage,
} from '../src/question-bank/question-media.helper.js';

// Valid 1x1 PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Checkpoint 3 Private Media & Storage Migration (kjnkfxerxkualtkmswei)', () => {
  let prisma: PrismaClient;
  let config: ConfigService;
  const uploadedPaths: string[] = [];
  const createdQuestionIds: string[] = [];
  let createdCourseSubjectId: string | null = null;
  let createdCourseId: string | null = null;
  let createdSubjectId: string | null = null;
  let createdProfileId: string | null = null;

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required for integration tests.');
    }
    const pool = new Pool({
      ...databasePoolConfig(connectionString),
      max: 2,
      min: 0,
    });
    pool.on('error', () => undefined);
    prisma = new PrismaClient({
      adapter: new PrismaPg(pool),
    });
    await prisma.$connect();
    config = new ConfigService(process.env);
  }, 60_000);

  afterAll(async () => {
    for (const mediaPath of uploadedPaths) {
      await deletePrivateQuestionMedia(config, mediaPath).catch(() => undefined);
    }
    if (createdQuestionIds.length > 0) {
      await prisma.question.deleteMany({
        where: { id: { in: createdQuestionIds } },
      });
    }
    if (createdCourseSubjectId) {
      await prisma.courseSubject.deleteMany({
        where: { id: createdCourseSubjectId },
      });
    }
    if (createdCourseId) {
      await prisma.course.deleteMany({ where: { id: createdCourseId } });
    }
    if (createdSubjectId) {
      await prisma.subject.deleteMany({ where: { id: createdSubjectId } });
    }
    if (createdProfileId) {
      await prisma.userProfile.deleteMany({ where: { id: createdProfileId } });
    }
    await prisma.$disconnect();
  }, 60_000);

  it('uploads to private bucket, denies direct anonymous access, fetches via service key, and protects referenced media from deletion', async () => {
    const uploaded = await uploadQuestionImage(config, {
      buffer: TINY_PNG,
      mimetype: 'image/png',
      originalname: 'dummy-cp3.png',
      size: TINY_PNG.length,
    });
    uploadedPaths.push(uploaded.path);

    expect(uploaded.path).toMatch(/^questions\/\d{4}\/[a-f0-9-]+\.png$/);
    expect(uploaded.url).toContain('/api/media/question-media?');
    expect(uploaded.url).not.toContain('/storage/v1/object/public/');

    // Direct anonymous public URL must be denied when bucket is private
    const supabaseUrl = process.env.SUPABASE_URL!.replace(/\/$/, '');
    const bucket = process.env.QUESTION_MEDIA_BUCKET?.trim() || 'question-media';
    const anonRes = await fetch(
      `${supabaseUrl}/storage/v1/object/public/${bucket}/${uploaded.path}`,
    );
    expect(anonRes.ok).toBe(false);
    expect([400, 403, 404]).toContain(anonRes.status);

    // Authenticated server-side fetch succeeds and measures latency
    const t0 = performance.now();
    const fetched = await fetchPrivateQuestionMedia(config, uploaded.path);
    const deliveryMs = performance.now() - t0;
    expect(fetched.contentType).toBe('image/png');
    expect(fetched.buffer.equals(TINY_PNG)).toBe(true);
    expect(deliveryMs).toBeLessThan(8_000);

    // Create a dummy question referencing legacy public URL to test dry-run & execute migration
    const suffix = Date.now();
    const profile = await prisma.userProfile.create({
      data: { displayName: 'CP3 Migration Test Admin' },
      select: { id: true },
    });
    createdProfileId = profile.id;

    const [course, subject] = await Promise.all([
      prisma.course.create({
        data: { code: `CP3C-${suffix}`, title: 'CP3 Test Course' },
        select: { id: true },
      }),
      prisma.subject.create({
        data: { code: `CP3S-${suffix}`, name: 'CP3 Test Subject' },
        select: { id: true },
      }),
    ]);
    createdCourseId = course.id;
    createdSubjectId = subject.id;

    const cs = await prisma.courseSubject.create({
      data: { courseId: course.id, subjectId: subject.id, position: 1 },
      select: { id: true },
    });
    createdCourseSubjectId = cs.id;

    const legacyPublicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${uploaded.path}`;
    const q = await prisma.question.create({
      data: {
        externalId: `CP3Q-${suffix}`,
        courseSubjectId: cs.id,
        createdById: profile.id,
        textEn: 'CP3 private media test question',
        questionImageUrl: legacyPublicUrl,
      },
      select: { id: true },
    });
    createdQuestionIds.push(q.id);

    // Dry run should detect 1 question without modifying DB
    const drySummary = await runMediaPathMigration(prisma, { dryRun: true, bucket });
    expect(drySummary.questionsUpdated).toBeGreaterThanOrEqual(1);
    const beforeExec = await prisma.question.findUnique({
      where: { id: q.id },
      select: { questionImageUrl: true },
    });
    expect(beforeExec?.questionImageUrl).toBe(legacyPublicUrl);

    // Execute migration normalizes to canonical path
    const execSummary = await runMediaPathMigration(prisma, { dryRun: false, bucket });
    expect(execSummary.questionsUpdated).toBeGreaterThanOrEqual(1);
    const afterExec = await prisma.question.findUnique({
      where: { id: q.id },
      select: { questionImageUrl: true },
    });
    expect(afterExec?.questionImageUrl).toBe(uploaded.path);

    // Referenced media cannot be deleted
    const accessSvc = new QuestionMediaAccessService(
      prisma as never,
      {} as never,
      {} as never,
    );
    await expect(
      accessSvc.assertMediaNotReferenced(uploaded.path),
    ).rejects.toBeInstanceOf(ConflictException);

    // After question is deleted, media can be safely deleted
    await prisma.question.delete({ where: { id: q.id } });
    createdQuestionIds.length = 0;
    await expect(
      accessSvc.assertMediaNotReferenced(uploaded.path),
    ).resolves.toBeUndefined();
    await expect(
      deletePrivateQuestionMedia(config, uploaded.path),
    ).resolves.toBeUndefined();
  }, 60_000);
});
