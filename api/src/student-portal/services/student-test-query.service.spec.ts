import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { invalidateStudentCatalogCache } from './student-catalog-cache.util.js';
import { StudentTestQueryService } from './student-test-query.service.js';

function createBaseTest(overrides: Record<string, unknown> = {}) {
  return {
    id: '00000000-0000-4000-8000-000000000101',
    code: 'NEET-MOCK-1',
    title: 'NEET Mock Test 1',
    description: 'Full syllabus mock',
    testType: 'FULL_MOCK',
    durationMinutes: 180,
    totalQuestions: 2,
    totalMarks: 8,
    passingMarks: 4,
    hasNegativeMarking: true,
    correctMarks: 4,
    negativeMarks: 1,
    maxAttempts: 2,
    showResultsImmediately: true,
    instructionsEn: null,
    instructionsTa: null,
    scheduledAt: null,
    availableUntil: null,
    category: { id: 'cat-1', name: 'NEET' },
    testSeries: {
      id: 'series-1',
      title: 'Grand Series',
      category: { id: 'cat-1', name: 'NEET' },
    },
    _count: { questions: 2 },
    ...overrides,
  };
}

describe('StudentTestQueryService', () => {
  it('caches shared test metadata across students while isolating student-specific attempts and results', async () => {
    invalidateStudentCatalogCache();
    const testRow = createBaseTest();
    const assessmentTestFindMany = vi.fn().mockResolvedValue([testRow]);
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        { testId: testRow.id, code: 'PHY', name: 'Physics', questionCount: 2 },
      ])
      .mockResolvedValueOnce([{ testId: testRow.id, title: 'Kinematics' }]);

    const testAttemptFindMany = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'att-s1',
          assessmentTestId: testRow.id,
          attemptNumber: 1,
          status: 'EVALUATED',
          startedAt: new Date(),
          submittedAt: new Date(),
          expiresAt: new Date(),
          result: {
            totalMarksScored: 8,
            maxMarks: 8,
            percentage: 100,
            accuracyPercentage: 100,
          },
        },
      ])
      .mockResolvedValueOnce([]);

    const service = new StudentTestQueryService({
      assessmentTest: { findMany: assessmentTestFindMany },
      testAttempt: { findMany: testAttemptFindMany },
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    const s1Tests = await service.getPublishedAssessmentTests('student-1');
    const s2Tests = await service.getPublishedAssessmentTests('student-2');

    expect(assessmentTestFindMany).toHaveBeenCalledTimes(1);
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(testAttemptFindMany).toHaveBeenCalledTimes(2);

    expect(s1Tests[0].attemptCount).toBe(1);
    expect(s1Tests[0].latestResult?.score).toBe(8);
    expect(s1Tests[0].subjects).toEqual([
      { code: 'PHY', name: 'Physics', questionCount: 2 },
    ]);
    expect(s1Tests[0].chapters).toEqual(['Kinematics']);

    expect(s2Tests[0].attemptCount).toBe(0);
    expect(s2Tests[0].latestResult).toBeNull();
    expect(s2Tests[0].availabilityStatus).toBe('LIVE');
  });

  it('invalidates shared test metadata immediately on catalog mutation', async () => {
    invalidateStudentCatalogCache();
    const testRow = createBaseTest();
    const assessmentTestFindMany = vi.fn().mockResolvedValue([testRow]);
    const queryRaw = vi.fn().mockResolvedValue([]);
    const testAttemptFindMany = vi.fn().mockResolvedValue([]);

    const service = new StudentTestQueryService({
      assessmentTest: { findMany: assessmentTestFindMany },
      testAttempt: { findMany: testAttemptFindMany },
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    await service.getPublishedAssessmentTests('student-1');
    expect(assessmentTestFindMany).toHaveBeenCalledTimes(1);

    invalidateStudentCatalogCache();
    await service.getPublishedAssessmentTests('student-1');
    expect(assessmentTestFindMany).toHaveBeenCalledTimes(2);
  });

  it('hides incomplete tests unless the student has attempt history and withholds hidden results', async () => {
    invalidateStudentCatalogCache();
    const completeWithheld = createBaseTest({
      id: '00000000-0000-4000-8000-000000000201',
      showResultsImmediately: false,
      _count: { questions: 2 },
      totalQuestions: 2,
    });
    const incompleteNoHistory = createBaseTest({
      id: '00000000-0000-4000-8000-000000000202',
      _count: { questions: 1 },
      totalQuestions: 2,
    });

    const service = new StudentTestQueryService({
      assessmentTest: {
        findMany: vi
          .fn()
          .mockResolvedValue([completeWithheld, incompleteNoHistory]),
      },
      testAttempt: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'att-1',
            assessmentTestId: completeWithheld.id,
            attemptNumber: 1,
            status: 'EVALUATED',
            startedAt: new Date(),
            submittedAt: new Date(),
            expiresAt: new Date(),
            result: {
              totalMarksScored: 4,
              maxMarks: 8,
              percentage: 50,
              accuracyPercentage: 50,
            },
          },
        ]),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
    } as unknown as PrismaService);

    const tests = await service.getPublishedAssessmentTests('student-1');
    expect(tests).toHaveLength(1);
    expect(tests[0].id).toBe(completeWithheld.id);
    expect(tests[0].latestResult).toBeNull();
  });
});
