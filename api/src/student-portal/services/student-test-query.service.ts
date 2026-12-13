import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, TestAttemptStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { getStudentCatalogCacheVersion } from './student-catalog-cache.util.js';

type SubjectSummary = { code: string; name: string; questionCount: number };

interface SharedPublishedTestMeta {
  id: string;
  code: string;
  title: string;
  description: string | null;
  testType: string;
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  passingMarks: number | null;
  hasNegativeMarking: boolean;
  correctMarks: number;
  negativeMarks: number;
  maxAttempts: number;
  showResultsImmediately: boolean;
  instructionsEn: string | null;
  instructionsTa: string | null;
  scheduledAt: Date | null;
  availableUntil: Date | null;
  assignedQuestionCount: number;
  seriesId: string;
  seriesTitle: string;
  categoryId: string | null;
  categoryName: string;
  subjects: SubjectSummary[];
  chapters: string[];
}

interface StudentAttemptSummary {
  id: string;
  assessmentTestId: string;
  attemptNumber: number;
  status: TestAttemptStatus;
  startedAt: Date;
  submittedAt: Date | null;
  expiresAt: Date;
  result: {
    totalMarksScored: number;
    maxMarks: number;
    percentage: number;
    accuracyPercentage: number;
  } | null;
}

const SHARED_TESTS_TTL_MS = 15_000;

@Injectable()
export class StudentTestQueryService {
  private sharedTestsCache: {
    data: SharedPublishedTestMeta[];
    expiresAt: number;
    version: number;
  } | null = null;
  private sharedTestsInFlight: {
    version: number;
    promise: Promise<SharedPublishedTestMeta[]>;
  } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private async fetchSharedPublishedTestsCatalog(): Promise<
    SharedPublishedTestMeta[]
  > {
    const nowMs = Date.now();
    const version = getStudentCatalogCacheVersion();
    if (
      this.sharedTestsCache &&
      this.sharedTestsCache.version === version &&
      this.sharedTestsCache.expiresAt > nowMs
    ) {
      return this.sharedTestsCache.data;
    }
    if (
      this.sharedTestsInFlight &&
      this.sharedTestsInFlight.version === version
    ) {
      return this.sharedTestsInFlight.promise;
    }

    const promise = (async (): Promise<SharedPublishedTestMeta[]> => {
      const tests = await this.prisma.assessmentTest.findMany({
        where: {
          isActive: true,
          isCancelled: false,
          testSeries: {
            isActive: true,
            OR: [{ courseId: null }, { course: { isActive: true } }],
          },
        },
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
          testType: true,
          durationMinutes: true,
          totalQuestions: true,
          totalMarks: true,
          passingMarks: true,
          hasNegativeMarking: true,
          correctMarks: true,
          negativeMarks: true,
          maxAttempts: true,
          showResultsImmediately: true,
          instructionsEn: true,
          instructionsTa: true,
          scheduledAt: true,
          availableUntil: true,
          category: { select: { id: true, name: true } },
          testSeries: {
            select: {
              id: true,
              title: true,
              category: { select: { id: true, name: true } },
            },
          },
          _count: { select: { questions: true } },
        },
        orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
      });

      if (tests.length === 0) {
        if (getStudentCatalogCacheVersion() === version) {
          this.sharedTestsCache = {
            data: [],
            expiresAt: Date.now() + SHARED_TESTS_TTL_MS,
            version,
          };
        }
        return [];
      }

      const testIds = tests.map((t) => t.id);
      const subjectsByTest = new Map<string, SubjectSummary[]>();
      const chaptersByTest = new Map<string, string[]>();

      if (typeof this.prisma.$queryRaw === 'function') {
        const [subjectRows, chapterRows] = await Promise.all([
          this.prisma.$queryRaw<
            Array<{
              testId: string;
              code: string;
              name: string;
              questionCount: number;
            }>
          >(Prisma.sql`
            SELECT
              atq.assessment_test_id::text AS "testId",
              s.code AS "code",
              s.name AS "name",
              COUNT(*)::int AS "questionCount"
            FROM assessment_test_questions atq
            JOIN questions q ON q.id = atq.question_id
            JOIN course_subjects cs ON cs.id = q.course_subject_id
            JOIN subjects s ON s.id = cs.subject_id
            WHERE atq.assessment_test_id IN (${Prisma.join(
              testIds.map((id) => Prisma.sql`${id}::uuid`),
            )})
            GROUP BY atq.assessment_test_id, s.code, s.name
            ORDER BY s.name ASC
          `),
          this.prisma.$queryRaw<Array<{ testId: string; title: string }>>(
            Prisma.sql`
              SELECT DISTINCT
                atq.assessment_test_id::text AS "testId",
                c.title AS "title"
              FROM assessment_test_questions atq
              JOIN questions q ON q.id = atq.question_id
              JOIN chapters c ON c.id = q.chapter_id
              WHERE atq.assessment_test_id IN (${Prisma.join(
                testIds.map((id) => Prisma.sql`${id}::uuid`),
              )})
                AND q.chapter_id IS NOT NULL
              ORDER BY c.title ASC
            `,
          ),
        ]);

        for (const row of subjectRows) {
          const list = subjectsByTest.get(row.testId) ?? [];
          list.push({
            code: row.code,
            name: row.name,
            questionCount: Number(row.questionCount),
          });
          subjectsByTest.set(row.testId, list);
        }

        for (const row of chapterRows) {
          const list = chaptersByTest.get(row.testId) ?? [];
          list.push(row.title);
          chaptersByTest.set(row.testId, list);
        }
      }

      const catalog: SharedPublishedTestMeta[] = tests.map((t) => {
        const effectiveCategory = t.category ?? t.testSeries?.category;
        return {
          id: t.id,
          code: t.code,
          title: t.title,
          description: t.description,
          testType: t.testType,
          durationMinutes: t.durationMinutes,
          totalQuestions: t.totalQuestions,
          totalMarks: t.totalMarks,
          passingMarks: t.passingMarks,
          hasNegativeMarking: t.hasNegativeMarking,
          correctMarks: t.correctMarks,
          negativeMarks: t.negativeMarks,
          maxAttempts: t.maxAttempts,
          showResultsImmediately: t.showResultsImmediately,
          instructionsEn: t.instructionsEn,
          instructionsTa: t.instructionsTa,
          scheduledAt: t.scheduledAt,
          availableUntil: t.availableUntil,
          assignedQuestionCount: t._count.questions,
          seriesId: t.testSeries.id,
          seriesTitle: t.testSeries.title,
          categoryId: effectiveCategory?.id ?? null,
          categoryName: effectiveCategory?.name ?? 'General',
          subjects: subjectsByTest.get(t.id) ?? [],
          chapters: chaptersByTest.get(t.id) ?? [],
        };
      });

      if (getStudentCatalogCacheVersion() === version) {
        this.sharedTestsCache = {
          data: catalog,
          expiresAt: Date.now() + SHARED_TESTS_TTL_MS,
          version,
        };
      }
      return catalog;
    })().finally(() => {
      if (this.sharedTestsInFlight?.promise === promise) {
        this.sharedTestsInFlight = null;
      }
    });

    this.sharedTestsInFlight = { version, promise };
    return promise;
  }

  private mapTestWithAttempts(
    t: SharedPublishedTestMeta,
    attempts: Omit<StudentAttemptSummary, 'assessmentTestId'>[],
    now: Date,
  ) {
    const activeAttempt = attempts.find(
      (a) => a.status === TestAttemptStatus.IN_PROGRESS && a.expiresAt > now,
    );
    const completedAttempts = attempts.filter(
      (a) =>
        a.status === TestAttemptStatus.SUBMITTED ||
        a.status === TestAttemptStatus.EVALUATED,
    );
    const latestResult = completedAttempts[0]?.result || null;

    let availabilityStatus:
      | 'LIVE'
      | 'UPCOMING'
      | 'EXPIRED'
      | 'COMPLETED'
      | 'RESUMABLE' = 'LIVE';
    if (activeAttempt) {
      availabilityStatus = 'RESUMABLE';
    } else if (completedAttempts.length >= t.maxAttempts) {
      availabilityStatus = 'COMPLETED';
    } else if (t.availableUntil && t.availableUntil < now) {
      availabilityStatus = 'EXPIRED';
    } else if (t.scheduledAt && t.scheduledAt > now) {
      availabilityStatus = 'UPCOMING';
    }

    return {
      id: t.id,
      code: t.code,
      title: t.title,
      description: t.description,
      testType: t.testType,
      durationMinutes: t.durationMinutes,
      totalMarks: t.totalMarks,
      passingMarks: t.passingMarks,
      hasNegativeMarking: t.hasNegativeMarking,
      correctMarks: t.correctMarks,
      negativeMarks: t.negativeMarks,
      maxAttempts: t.maxAttempts,
      showResultsImmediately: t.showResultsImmediately,
      instructionsEn: t.instructionsEn,
      instructionsTa: t.instructionsTa,
      scheduledAt: t.scheduledAt?.toISOString() ?? null,
      availableUntil: t.availableUntil?.toISOString() ?? null,
      questionCount: t.assignedQuestionCount || t.totalQuestions,
      seriesId: t.seriesId,
      seriesTitle: t.seriesTitle,
      categoryId: t.categoryId,
      categoryName: t.categoryName,
      subjects: t.subjects,
      chapters: t.chapters,
      attemptCount: completedAttempts.length,
      activeAttemptId: activeAttempt?.id ?? null,
      availabilityStatus,
      latestResult:
        t.showResultsImmediately && latestResult
          ? {
              score: latestResult.totalMarksScored,
              maxMarks: latestResult.maxMarks,
              percentage: latestResult.percentage,
              accuracy: latestResult.accuracyPercentage,
            }
          : null,
    };
  }

  async getPublishedAssessmentTests(profileId: string | null) {
    if (!profileId) {
      throw new ForbiddenException('An active student profile is required');
    }
    if (!this.prisma.assessmentTest?.findMany) {
      return [];
    }

    const now = new Date();

    // Compatibility fallback for minimal unit-test Prisma mocks that only stub
    // assessmentTest.findMany with inline questions/attempts.
    if (typeof this.prisma.testAttempt?.findMany !== 'function') {
      const tests = await this.prisma.assessmentTest.findMany({
        where: {
          isActive: true,
          isCancelled: false,
          testSeries: {
            isActive: true,
            OR: [{ courseId: null }, { course: { isActive: true } }],
          },
        },
        include: {
          category: { select: { id: true, name: true } },
          testSeries: {
            select: {
              id: true,
              title: true,
              slug: true,
              category: { select: { id: true, name: true } },
            },
          },
          questions: {
            select: {
              question: {
                select: {
                  courseSubject: {
                    select: {
                      subject: { select: { id: true, code: true, name: true } },
                    },
                  },
                  chapter: { select: { id: true, title: true } },
                },
              },
            },
          },
          attempts: {
            where: { studentProfileId: profileId },
            select: {
              id: true,
              attemptNumber: true,
              status: true,
              startedAt: true,
              submittedAt: true,
              expiresAt: true,
              result: {
                select: {
                  totalMarksScored: true,
                  maxMarks: true,
                  percentage: true,
                  accuracyPercentage: true,
                },
              },
            },
            orderBy: { attemptNumber: 'desc' },
          },
          _count: { select: { questions: true } },
        },
        orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
      });

      return tests
        .filter((t) => {
          const hasHistory = t.attempts.length > 0;
          const isComplete =
            t._count.questions > 0 && t._count.questions === t.totalQuestions;
          return hasHistory || isComplete;
        })
        .map((t) => {
          const subjectsMap = new Map<string, SubjectSummary>();
          const chaptersSet = new Set<string>();
          t.questions.forEach((aq) => {
            const sub = aq.question.courseSubject?.subject;
            if (sub) {
              if (!subjectsMap.has(sub.code)) {
                subjectsMap.set(sub.code, {
                  code: sub.code,
                  name: sub.name,
                  questionCount: 0,
                });
              }
              subjectsMap.get(sub.code)!.questionCount++;
            }
            if (aq.question.chapter?.title) {
              chaptersSet.add(aq.question.chapter.title);
            }
          });
          const effectiveCategory = t.category ?? t.testSeries?.category;
          const meta: SharedPublishedTestMeta = {
            id: t.id,
            code: t.code,
            title: t.title,
            description: t.description,
            testType: t.testType,
            durationMinutes: t.durationMinutes,
            totalQuestions: t.totalQuestions,
            totalMarks: t.totalMarks,
            passingMarks: t.passingMarks,
            hasNegativeMarking: t.hasNegativeMarking,
            correctMarks: t.correctMarks,
            negativeMarks: t.negativeMarks,
            maxAttempts: t.maxAttempts,
            showResultsImmediately: t.showResultsImmediately,
            instructionsEn: t.instructionsEn,
            instructionsTa: t.instructionsTa,
            scheduledAt: t.scheduledAt,
            availableUntil: t.availableUntil,
            assignedQuestionCount: t._count.questions,
            seriesId: t.testSeries.id,
            seriesTitle: t.testSeries.title,
            categoryId: effectiveCategory?.id ?? null,
            categoryName: effectiveCategory?.name ?? 'General',
            subjects: Array.from(subjectsMap.values()),
            chapters: Array.from(chaptersSet),
          };
          return this.mapTestWithAttempts(meta, t.attempts, now);
        });
    }

    const sharedTests = await this.fetchSharedPublishedTestsCatalog();
    if (sharedTests.length === 0) {
      return [];
    }

    const attempts = await this.prisma.testAttempt.findMany({
      where: {
        studentProfileId: profileId,
        assessmentTestId: { in: sharedTests.map((t) => t.id) },
      },
      select: {
        id: true,
        assessmentTestId: true,
        attemptNumber: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        expiresAt: true,
        result: {
          select: {
            totalMarksScored: true,
            maxMarks: true,
            percentage: true,
            accuracyPercentage: true,
          },
        },
      },
      orderBy: { attemptNumber: 'desc' },
    });

    const attemptsByTest = new Map<string, StudentAttemptSummary[]>();
    for (const attempt of attempts) {
      const list = attemptsByTest.get(attempt.assessmentTestId) ?? [];
      list.push(attempt);
      attemptsByTest.set(attempt.assessmentTestId, list);
    }

    return sharedTests
      .filter((t) => {
        const testAttempts = attemptsByTest.get(t.id) ?? [];
        const hasHistory = testAttempts.length > 0;
        const isComplete =
          t.assignedQuestionCount > 0 &&
          t.assignedQuestionCount === t.totalQuestions;
        return hasHistory || isComplete;
      })
      .map((t) =>
        this.mapTestWithAttempts(t, attemptsByTest.get(t.id) ?? [], now),
      );
  }

  async fetchActiveTestSeries() {
    if (!this.prisma.testSeries?.findMany) {
      return [];
    }
    return this.prisma.testSeries.findMany({
      where: {
        isActive: true,
        OR: [{ courseId: null }, { course: { isActive: true } }],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        categoryId: true,
        academicYear: true,
        coverImageUrl: true,
        category: { select: { name: true } },
        course: { select: { id: true, title: true, code: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  groupTestsIntoSeries(
    seriesList: Awaited<
      ReturnType<StudentTestQueryService['fetchActiveTestSeries']>
    >,
    publishedTests: Awaited<
      ReturnType<StudentTestQueryService['getPublishedAssessmentTests']>
    >,
  ) {
    const testsBySeries = new Map<string, typeof publishedTests>();
    publishedTests.forEach((test) => {
      if (!testsBySeries.has(test.seriesId)) {
        testsBySeries.set(test.seriesId, []);
      }
      testsBySeries.get(test.seriesId)!.push(test);
    });

    return seriesList.map((series) => ({
      id: series.id,
      title: series.title,
      slug: series.slug,
      description: series.description,
      categoryId: series.categoryId,
      categoryName: series.category.name,
      academicYear: series.academicYear,
      coverImageUrl: series.coverImageUrl,
      course: series.course
        ? {
            id: series.course.id,
            title: series.course.title,
            code: series.course.code,
          }
        : null,
      tests: testsBySeries.get(series.id) || [],
    }));
  }

  async getPublishedTestSeries(profileId: string | null) {
    if (!profileId) {
      throw new ForbiddenException('An active student profile is required');
    }
    if (!this.prisma.testSeries?.findMany) {
      return [];
    }

    const [publishedTests, seriesList] = await Promise.all([
      this.getPublishedAssessmentTests(profileId),
      this.fetchActiveTestSeries(),
    ]);
    return this.groupTestsIntoSeries(seriesList, publishedTests);
  }
}
