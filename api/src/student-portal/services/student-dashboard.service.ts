import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import {
  buildQuestionMediaProxyUrl,
} from '../../question-bank/question-media-path.util.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { getStudentCatalogCacheVersion } from './student-catalog-cache.util.js';
import { StudentTestQueryService } from './student-test-query.service.js';

@Injectable()
export class StudentDashboardService {
  private readonly testQuery: StudentTestQueryService;
  private sharedCatalogCache: {
    data: {
      courses: unknown[];
      recentQuestions: unknown[];
      summary: [number, number, number, number];
      seriesList: unknown[];
    };
    expiresAt: number;
    version: number;
  } | null = null;
  private sharedCatalogInFlight: {
    version: number;
    promise: Promise<{
      courses: unknown[];
      recentQuestions: unknown[];
      summary: [number, number, number, number];
      seriesList: unknown[];
    }>;
  } | null = null;
  private readonly SHARED_CATALOG_TTL_MS = 15_000;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() testQuery?: StudentTestQueryService,
  ) {
    this.testQuery = testQuery ?? new StudentTestQueryService(prisma);
  }

  private async getSharedCatalog(now: Date) {
    const nowMs = Date.now();
    const version = getStudentCatalogCacheVersion();
    if (
      this.sharedCatalogCache &&
      this.sharedCatalogCache.version === version &&
      this.sharedCatalogCache.expiresAt > nowMs
    ) {
      return this.sharedCatalogCache.data;
    }
    if (this.sharedCatalogInFlight && this.sharedCatalogInFlight.version === version) {
      return this.sharedCatalogInFlight.promise;
    }

    const promise = (async () => {
      const [courses, recentQuestions, summary, seriesList] = await Promise.all([
        this.prisma.course.findMany({
          where: { isActive: true },
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
            courseSubjects: {
              where: { isActive: true, subject: { isActive: true } },
              orderBy: [{ position: 'asc' }, { subject: { name: 'asc' } }],
              select: {
                id: true,
                subject: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    description: true,
                  },
                },
                _count: {
                  select: {
                    chapters: { where: { isActive: true } },
                    questions: {
                      where: {
                        isActive: true,
                        OR: [{ chapterId: null }, { chapter: { isActive: true } }],
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { title: 'asc' },
        }),
        this.prisma.question.findMany({
          where: {
            isActive: true,
            courseSubject: {
              isActive: true,
              course: { isActive: true },
              subject: { isActive: true },
            },
            OR: [{ chapterId: null }, { chapter: { isActive: true } }],
            assessmentQuestions: {
              none: {
                assessmentTest: {
                  isCancelled: false,
                  OR: [
                    { isActive: false },
                    { scheduledAt: { gt: now } },
                    { availableUntil: { gt: now } },
                    { testSeries: { isActive: false } },
                  ],
                },
              },
            },
          },
          select: {
            id: true,
            externalId: true,
            type: true,
            language: true,
            difficulty: true,
            textEn: true,
            textTa: true,
            questionImageUrl: true,
            updatedAt: true,
            chapter: { select: { id: true, title: true } },
            courseSubject: {
              select: {
                course: { select: { id: true, code: true, title: true } },
                subject: { select: { id: true, code: true, name: true } },
              },
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: 12,
        }),
        Promise.all([
          this.prisma.course.count({ where: { isActive: true } }),
          this.prisma.subject.count({
            where: {
              isActive: true,
              courseSubjects: {
                some: { isActive: true, course: { isActive: true } },
              },
            },
          }),
          this.prisma.chapter.count({
            where: {
              isActive: true,
              courseSubject: {
                isActive: true,
                course: { isActive: true },
                subject: { isActive: true },
              },
            },
          }),
          this.prisma.question.count({
            where: {
              isActive: true,
              courseSubject: {
                isActive: true,
                course: { isActive: true },
                subject: { isActive: true },
              },
              OR: [{ chapterId: null }, { chapter: { isActive: true } }],
            },
          }),
        ]),
        this.testQuery.fetchActiveTestSeries(),
      ]);

      const data = { courses, recentQuestions, summary, seriesList };
      if (getStudentCatalogCacheVersion() === version) {
        this.sharedCatalogCache = {
          data,
          expiresAt: Date.now() + this.SHARED_CATALOG_TTL_MS,
          version,
        };
      }
      return data;
    })().finally(() => {
      if (this.sharedCatalogInFlight?.promise === promise) {
        this.sharedCatalogInFlight = null;
      }
    });

    this.sharedCatalogInFlight = { version, promise };
    return promise;
  }

  async getDashboard(profileId: string | null) {
    if (!profileId) {
      throw new ForbiddenException('An active student profile is required');
    }

    const now = new Date();
    const [profile, sharedCatalog, publishedAssessmentTests, analytics] =
      await Promise.all([
        this.prisma.userProfile.findUnique({
          where: { id: profileId },
          select: {
            id: true,
            displayName: true,
            email: true,
            institutionMembership: {
              select: {
                studentId: true,
                studentCategory: true,
                paymentStatus: true,
                paidAccessUntil: true,
              },
            },
          },
        }),
        this.getSharedCatalog(now),
        this.testQuery.getPublishedAssessmentTests(profileId),
        this.computeStudentAnalytics(profileId),
      ]);

    if (!profile?.institutionMembership) {
      throw new ForbiddenException('Student access record is required');
    }

    const { courses, recentQuestions, summary, seriesList } = sharedCatalog as {
      courses: Array<{
        id: string;
        code: string;
        title: string;
        description: string | null;
        courseSubjects: Array<{
          subject: {
            id: string;
            code: string;
            name: string;
            description: string | null;
          };
          _count: { chapters: number; questions: number };
        }>;
      }>;
      recentQuestions: Array<{
        id: string;
        externalId: string | null;
        type: string;
        language: string;
        difficulty: string;
        textEn: string;
        textTa: string | null;
        questionImageUrl: string | null;
        updatedAt: Date;
        chapter: { id: string; title: string } | null;
        courseSubject: {
          course: { id: string; code: string; title: string };
          subject: { id: string; code: string; name: string };
        };
      }>;
      summary: [number, number, number, number];
      seriesList: Awaited<ReturnType<StudentTestQueryService['fetchActiveTestSeries']>>;
    };
    const publishedTestSeries = this.testQuery.groupTestsIntoSeries(
      seriesList,
      publishedAssessmentTests,
    );

    const [activeCourses, activeSubjects, activeChapters, activeQuestions] =
      summary;
    const publishedMocksCount = publishedAssessmentTests.length;

    const mappedTests = publishedAssessmentTests.map((t) => ({
      id: t.id,
      code: t.code,
      title: t.title,
      description:
        t.description || `${t.seriesTitle} - ${t.categoryName}`,
      durationMinutes: t.durationMinutes,
      totalMarks: t.totalMarks,
      hasNegativeMarking: t.hasNegativeMarking,
      correctMarks: t.correctMarks,
      negativeMarks: t.negativeMarks,
      instructionsEn: t.instructionsEn,
      instructionsTa: t.instructionsTa,
      scheduledAt: t.scheduledAt,
      availableUntil: t.availableUntil,
      questionCount: t.questionCount,
      testType: t.testType,
      seriesId: t.seriesId,
      seriesTitle: t.seriesTitle,
      categoryId: t.categoryId,
      categoryName: t.categoryName,
      subjects: t.subjects,
      attemptCount: t.attemptCount,
      maxAttempts: t.maxAttempts,
      activeAttemptId: t.activeAttemptId,
      availabilityStatus: t.availabilityStatus,
      latestResult: t.latestResult,
    }));

    return {
      student: {
        profileId: profile.id,
        displayName: profile.displayName,
        email: profile.email,
        studentId: profile.institutionMembership.studentId,
        category: profile.institutionMembership.studentCategory,
        paymentStatus: profile.institutionMembership.paymentStatus,
        paidAccessUntil:
          profile.institutionMembership.paidAccessUntil?.toISOString() ?? null,
      },
      summary: {
        activeCourses,
        activeSubjects,
        activeChapters,
        activeQuestions,
        publishedMocks: publishedMocksCount,
      },
      courses: courses.map((course) => ({
        id: course.id,
        code: course.code,
        title: course.title,
        description: course.description,
        subjects: course.courseSubjects.map((item) => ({
          id: item.subject.id,
          code: item.subject.code,
          name: item.subject.name,
          description: item.subject.description,
          chapterCount: item._count.chapters,
          questionCount: item._count.questions,
        })),
      })),
      mockTests: mappedTests,
      testSeries: publishedTestSeries,
      assessmentTests: publishedAssessmentTests,
      recentQuestions: recentQuestions.map((question) => ({
        id: question.id,
        externalId: question.externalId,
        type: question.type,
        language: question.language,
        difficulty: question.difficulty,
        textEn: question.textEn,
        textTa: question.textTa,
        questionImageUrl: buildQuestionMediaProxyUrl(question.questionImageUrl, {
          scope: 'dpp',
          questionId: question.id,
        }),
        updatedAt: question.updatedAt.toISOString(),
        chapter: question.chapter,
        course: question.courseSubject.course,
        subject: question.courseSubject.subject,
      })),
      analytics,
      generatedAt: now.toISOString(),
    };
  }

  async computeStudentAnalytics(profileId: string) {
    const emptyResult = {
      totalAttempts: 0,
      releasedResultsCount: 0,
      withheldResultsCount: 0,
      averageScore: 0,
      averagePercentage: 0,
      highestScore: 0,
      overallAccuracy: 0,
      subjectPerformance: {
        physics: { averageScore: 0, attempts: 0 },
        chemistry: { averageScore: 0, attempts: 0 },
        biology: { averageScore: 0, attempts: 0 },
      },
      recentResults: [],
    };

    if (
      typeof this.prisma.testResult?.findMany !== 'function' ||
      typeof this.prisma.testAttempt?.count !== 'function'
    ) {
      return emptyResult;
    }

    const releasedWhere = {
      studentProfileId: profileId,
      assessmentTest: { showResultsImmediately: true },
    };
    const round1 = (n: number) => Math.round(n * 10) / 10;

    if (typeof this.prisma.testResult.aggregate === 'function') {
      const [totalAttempts, agg, recentRows] = await Promise.all([
        this.prisma.testAttempt.count({
          where: {
            studentProfileId: profileId,
            status: { in: ['SUBMITTED', 'EVALUATED', 'TIMED_OUT'] },
          },
        }),
        this.prisma.testResult.aggregate({
          where: releasedWhere,
          _count: { _all: true },
          _avg: {
            totalMarksScored: true,
            percentage: true,
            accuracyPercentage: true,
            physicsScore: true,
            chemistryScore: true,
            biologyScore: true,
          },
          _max: { totalMarksScored: true },
        }),
        this.prisma.testResult.findMany({
          where: releasedWhere,
          orderBy: { calculatedAt: 'desc' },
          take: 10,
          select: {
            attemptId: true,
            totalMarksScored: true,
            maxMarks: true,
            percentage: true,
            accuracyPercentage: true,
            calculatedAt: true,
            assessmentTest: { select: { title: true, code: true } },
          },
        }),
      ]);

      const releasedCount = agg._count._all;
      const withheldResultsCount = Math.max(0, totalAttempts - releasedCount);

      if (releasedCount === 0) {
        return {
          ...emptyResult,
          totalAttempts,
          withheldResultsCount,
        };
      }

      return {
        totalAttempts,
        releasedResultsCount: releasedCount,
        withheldResultsCount,
        averageScore: round1(agg._avg.totalMarksScored ?? 0),
        averagePercentage: round1(agg._avg.percentage ?? 0),
        highestScore: agg._max.totalMarksScored ?? 0,
        overallAccuracy: round1(agg._avg.accuracyPercentage ?? 0),
        subjectPerformance: {
          physics: {
            averageScore: round1(agg._avg.physicsScore ?? 0),
            attempts: releasedCount,
          },
          chemistry: {
            averageScore: round1(agg._avg.chemistryScore ?? 0),
            attempts: releasedCount,
          },
          biology: {
            averageScore: round1(agg._avg.biologyScore ?? 0),
            attempts: releasedCount,
          },
        },
        recentResults: recentRows.map((r) => ({
          attemptId: r.attemptId,
          testTitle: r.assessmentTest.title,
          testCode: r.assessmentTest.code,
          score: r.totalMarksScored,
          maxMarks: r.maxMarks,
          percentage: round1(r.percentage),
          accuracy: round1(r.accuracyPercentage),
          calculatedAt: r.calculatedAt.toISOString(),
        })),
      };
    }

    const [totalAttempts, releasedResults] = await Promise.all([
      this.prisma.testAttempt.count({
        where: {
          studentProfileId: profileId,
          status: { in: ['SUBMITTED', 'EVALUATED', 'TIMED_OUT'] },
        },
      }),
      this.prisma.testResult.findMany({
        where: releasedWhere,
        orderBy: { calculatedAt: 'desc' },
        take: 50,
        include: {
          assessmentTest: { select: { title: true, code: true } },
        },
      }),
    ]);

    const releasedCount = releasedResults.length;
    const withheldResultsCount = Math.max(0, totalAttempts - releasedCount);

    if (releasedCount === 0) {
      return {
        ...emptyResult,
        totalAttempts,
        withheldResultsCount,
      };
    }

    const avgScore = round1(
      releasedResults.reduce((s, r) => s + r.totalMarksScored, 0) /
        releasedCount,
    );
    const avgPct = round1(
      releasedResults.reduce((s, r) => s + r.percentage, 0) / releasedCount,
    );
    const highestScore = Math.max(
      ...releasedResults.map((r) => r.totalMarksScored),
    );
    const overallAccuracy = round1(
      releasedResults.reduce((s, r) => s + r.accuracyPercentage, 0) /
        releasedCount,
    );

    const avgSubject = (vals: number[]) =>
      vals.length > 0
        ? round1(vals.reduce((a, b) => a + b, 0) / vals.length)
        : 0;

    return {
      totalAttempts,
      releasedResultsCount: releasedCount,
      withheldResultsCount,
      averageScore: avgScore,
      averagePercentage: avgPct,
      highestScore,
      overallAccuracy,
      subjectPerformance: {
        physics: {
          averageScore: avgSubject(releasedResults.map((r) => r.physicsScore)),
          attempts: releasedCount,
        },
        chemistry: {
          averageScore: avgSubject(releasedResults.map((r) => r.chemistryScore)),
          attempts: releasedCount,
        },
        biology: {
          averageScore: avgSubject(releasedResults.map((r) => r.biologyScore)),
          attempts: releasedCount,
        },
      },
      recentResults: releasedResults.slice(0, 10).map((r) => ({
        attemptId: r.attemptId,
        testTitle: r.assessmentTest.title,
        testCode: r.assessmentTest.code,
        score: r.totalMarksScored,
        maxMarks: r.maxMarks,
        percentage: round1(r.percentage),
        accuracy: round1(r.accuracyPercentage),
        calculatedAt: r.calculatedAt.toISOString(),
      })),
    };
  }
}
