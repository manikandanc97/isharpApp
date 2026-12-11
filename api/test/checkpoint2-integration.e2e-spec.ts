import { NotFoundException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { RateLimitService } from '../src/rate-limit/rate-limit.service.js';
import { StudentDppService } from '../src/student-portal/services/student-dpp.service.js';

describe('Checkpoint 2 Live PostgreSQL Integration (kjnkfxerxkualtkmswei)', () => {
  let prismaA: PrismaClient;
  let prismaB: PrismaClient;
  let rateLimitA: RateLimitService;
  let rateLimitB: RateLimitService;
  let dppService: StudentDppService;

  const createdBucketKeys: string[] = [];
  const createdProfileIds: string[] = [];
  let createdFixtureQuestionId: string | null = null;
  let createdFixtureCourseSubjectId: string | null = null;
  let createdFixtureCourseId: string | null = null;
  let createdFixtureSubjectId: string | null = null;

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required for integration tests.');
    }
    prismaA = new PrismaClient({
      adapter: new PrismaPg({ connectionString, max: 5 }),
    });
    prismaB = new PrismaClient({
      adapter: new PrismaPg({ connectionString, max: 5 }),
    });
    await Promise.all([prismaA.$connect(), prismaB.$connect()]);
    rateLimitA = new RateLimitService(prismaA as never);
    rateLimitB = new RateLimitService(prismaB as never);
    dppService = new StudentDppService(prismaA as never);
  }, 60_000);

  afterAll(async () => {
    if (createdBucketKeys.length > 0) {
      await prismaA.rateLimitBucket.deleteMany({
        where: { key: { in: createdBucketKeys } },
      });
    }
    if (createdProfileIds.length > 0) {
      await prismaA.studentDppState.deleteMany({
        where: { studentProfileId: { in: createdProfileIds } },
      });
    }
    if (createdFixtureQuestionId) {
      await prismaA.question.deleteMany({
        where: { id: createdFixtureQuestionId },
      });
    }
    if (createdFixtureCourseSubjectId) {
      await prismaA.courseSubject.deleteMany({
        where: { id: createdFixtureCourseSubjectId },
      });
    }
    if (createdFixtureCourseId) {
      await prismaA.course.deleteMany({
        where: { id: createdFixtureCourseId },
      });
    }
    if (createdFixtureSubjectId) {
      await prismaA.subject.deleteMany({
        where: { id: createdFixtureSubjectId },
      });
    }
    if (createdProfileIds.length > 0) {
      await prismaA.userProfile.deleteMany({
        where: { id: { in: createdProfileIds } },
      });
    }
    await Promise.all([prismaA.$disconnect(), prismaB.$disconnect()]);
  }, 60_000);

  it('enforces atomic distributed rate limits across two independent service instances under concurrency', async () => {
    const scope = `cp2-conc-${Date.now()}`;
    const identifier = '203.0.113.99';
    createdBucketKeys.push(rateLimitA.buildBucketKey(scope, identifier));

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        (idx % 2 === 0 ? rateLimitA : rateLimitB).consume({
          scope,
          identifier,
          limit: 3,
          windowMs: 60_000,
        }),
      ),
    );

    const allowedCount = results.filter((r) => r.allowed).length;
    const deniedCount = results.filter((r) => !r.allowed).length;

    expect(allowedCount).toBe(3);
    expect(deniedCount).toBe(5);
    for (const denied of results.filter((r) => !r.allowed)) {
      expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    }

    // Independent scope must not be affected
    const otherScope = `${scope}-other`;
    createdBucketKeys.push(rateLimitA.buildBucketKey(otherScope, identifier));
    const otherRes = await rateLimitB.consume({
      scope: otherScope,
      identifier,
      limit: 3,
      windowMs: 60_000,
    });
    expect(otherRes.allowed).toBe(true);
    expect(otherRes.count).toBe(1);
  }, 60_000);

  it('resets expired rate-limit windows and cleans up expired buckets', async () => {
    const scope = `cp2-exp-${Date.now()}`;
    const identifier = '203.0.113.100';
    const key = rateLimitA.buildBucketKey(scope, identifier);
    createdBucketKeys.push(key);

    await prismaA.rateLimitBucket.create({
      data: {
        key,
        count: 99,
        resetAt: new Date(Date.now() - 120_000),
      },
    });

    const afterReset = await rateLimitB.consume({
      scope,
      identifier,
      limit: 5,
      windowMs: 60_000,
    });
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.count).toBe(1);

    const expiredKey = rateLimitA.buildBucketKey(`${scope}-cleanup`, identifier);
    createdBucketKeys.push(expiredKey);
    await prismaA.rateLimitBucket.create({
      data: {
        key: expiredKey,
        count: 3,
        resetAt: new Date(Date.now() - 120_000),
      },
    });

    const deleted = await rateLimitA.cleanupExpiredBuckets(new Date());
    expect(deleted).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it('persists DPP practiced/bookmarked state per student with cross-account isolation and safe reconciliation', async () => {
    const [studentA, studentB] = await Promise.all([
      prismaA.userProfile.create({
        data: { displayName: 'CP2 Test Student A' },
        select: { id: true },
      }),
      prismaA.userProfile.create({
        data: { displayName: 'CP2 Test Student B' },
        select: { id: true },
      }),
    ]);
    createdProfileIds.push(studentA.id, studentB.id);

    let question = await prismaA.question.findFirst({
      where: {
        isActive: true,
        courseSubject: {
          isActive: true,
          course: { isActive: true },
          subject: { isActive: true },
        },
        OR: [{ chapterId: null }, { chapter: { isActive: true } }],
      },
      select: { id: true },
    });

    if (!question) {
      const suffix = Date.now();
      const [course, subject] = await Promise.all([
        prismaA.course.create({
          data: { code: `CP2C-${suffix}`, title: 'CP2 Test Course' },
          select: { id: true },
        }),
        prismaA.subject.create({
          data: { code: `CP2S-${suffix}`, name: 'CP2 Test Subject' },
          select: { id: true },
        }),
      ]);
      createdFixtureCourseId = course.id;
      createdFixtureSubjectId = subject.id;

      const courseSubject = await prismaA.courseSubject.create({
        data: { courseId: course.id, subjectId: subject.id, position: 1 },
        select: { id: true },
      });
      createdFixtureCourseSubjectId = courseSubject.id;

      question = await prismaA.question.create({
        data: {
          externalId: `CP2Q-${suffix}`,
          courseSubjectId: courseSubject.id,
          createdById: studentA.id,
          textEn: 'CP2 integration test question',
        },
        select: { id: true },
      });
      createdFixtureQuestionId = question.id;
    }

    const questionId = question.id;

    // Student A bookmarks and marks practiced
    await dppService.updateState(studentA.id, questionId, {
      isBookmarked: true,
      isPracticed: true,
    });
    // Idempotent repeat
    const repeat = await dppService.updateState(studentA.id, questionId, {
      isBookmarked: true,
      isPracticed: true,
    });
    expect(repeat.isBookmarked).toBe(true);
    expect(repeat.isPracticed).toBe(true);

    // Student A sees it; Student B does not
    const stateA = await dppService.getStates(studentA.id, [questionId]);
    const stateB = await dppService.getStates(studentB.id, [questionId]);
    expect(stateA.bookmarkedIds).toContain(questionId);
    expect(stateA.practicedIds).toContain(questionId);
    expect(stateB.bookmarkedIds).toEqual([]);
    expect(stateB.practicedIds).toEqual([]);

    // Unauthorized/missing question rejected
    await expect(
      dppService.updateState(
        studentA.id,
        '00000000-0000-4000-8000-000000000000',
        { isBookmarked: true },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    // Legacy reconciliation merges safely and rejects invalid IDs
    const reconciled = await dppService.reconcileLegacyStates(studentA.id, [
      { questionId, isPracticed: false, isBookmarked: true },
      { questionId: '00000000-0000-4000-8000-000000000000', isPracticed: true },
    ]);
    expect(reconciled.practicedIds).toContain(questionId);
    expect(reconciled.bookmarkedIds).toContain(questionId);
    expect(reconciled.rejectedCount).toBe(1);
  }, 60_000);
});
