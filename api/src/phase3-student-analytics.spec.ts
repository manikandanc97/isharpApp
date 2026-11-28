import { describe, expect, it, vi } from 'vitest';
import { StudentDashboardService } from './student-portal/services/student-dashboard.service.js';

describe('Phase 3 Real Student Analytics (UI-001)', () => {
  it('computes analytics strictly from student-owned released TestResult rows and excludes withheld results', async () => {
    const prisma: any = {
      testAttempt: {
        count: vi.fn().mockResolvedValue(3),
      },
      testResult: {
        findMany: vi.fn().mockResolvedValue([
          {
            attemptId: 'att-1',
            totalMarksScored: 600,
            maxMarks: 720,
            percentage: 83.3,
            accuracyPercentage: 90,
            physicsScore: 150,
            chemistryScore: 150,
            biologyScore: 300,
            calculatedAt: new Date('2026-11-28T10:00:00.000Z'),
            assessmentTest: { title: 'Grand Test 1', code: 'GT-01' },
          },
          {
            attemptId: 'att-2',
            totalMarksScored: 640,
            maxMarks: 720,
            percentage: 88.9,
            accuracyPercentage: 92,
            physicsScore: 160,
            chemistryScore: 160,
            biologyScore: 320,
            calculatedAt: new Date('2026-11-28T11:00:00.000Z'),
            assessmentTest: { title: 'Grand Test 2', code: 'GT-02' },
          },
        ]),
      },
    };

    const service = new StudentDashboardService(prisma);
    const analytics = await service.computeStudentAnalytics('student-1');

    expect(prisma.testResult.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          studentProfileId: 'student-1',
          assessmentTest: { showResultsImmediately: true },
        },
      }),
    );
    expect(analytics.totalAttempts).toBe(3);
    expect(analytics.releasedResultsCount).toBe(2);
    expect(analytics.withheldResultsCount).toBe(1);
    expect(analytics.averageScore).toBe(620);
    expect(analytics.highestScore).toBe(640);
    expect(analytics.subjectPerformance.physics.averageScore).toBe(155);
    expect(analytics.subjectPerformance.chemistry.averageScore).toBe(155);
    expect(analytics.subjectPerformance.biology.averageScore).toBe(310);
    expect(analytics.recentResults).toHaveLength(2);
  });

  it('distinguishes no-data state cleanly when student has 0 released results', async () => {
    const prisma: any = {
      testAttempt: { count: vi.fn().mockResolvedValue(1) },
      testResult: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const service = new StudentDashboardService(prisma);
    const analytics = await service.computeStudentAnalytics('student-1');

    expect(analytics.totalAttempts).toBe(1);
    expect(analytics.releasedResultsCount).toBe(0);
    expect(analytics.withheldResultsCount).toBe(1);
    expect(analytics.averageScore).toBe(0);
    expect(analytics.recentResults).toEqual([]);
  });
});
