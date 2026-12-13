import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin/admin.service.js';
import {
  getAdminResultsOverview,
} from './admin/admin-system.helper.js';
import { AuditLogService } from './audit-logs/audit-log.service.js';
import { databasePoolConfig } from './prisma/prisma.service.js';
import type { PrismaService } from './prisma/prisma.service.js';
import { StudentDashboardService } from './student-portal/services/student-dashboard.service.js';

describe('Phase 4 Performance & Scalability Regression Suite', () => {
  it('defaults Prisma connection pool max to 10, min to 2, and connectionTimeoutMillis to 30s', () => {
    const prevMax = process.env.DATABASE_POOL_MAX;
    const prevMin = process.env.DATABASE_POOL_MIN;
    delete process.env.DATABASE_POOL_MAX;
    delete process.env.DATABASE_POOL_MIN;
    try {
      const cfg = databasePoolConfig('postgresql://user:pass@localhost:5432/db');
      expect(cfg.max).toBe(10);
      expect(cfg.min).toBe(2);
      expect(cfg.connectionTimeoutMillis).toBe(30_000);
    } finally {
      if (prevMax !== undefined) process.env.DATABASE_POOL_MAX = prevMax;
      if (prevMin !== undefined) process.env.DATABASE_POOL_MIN = prevMin;
    }
  });

  it('paginates AdminService.listUsers with deterministic ordering and clamped limit', async () => {
    const count = vi.fn().mockResolvedValue(120);
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'u1',
        authUserId: 'a1',
        displayName: 'Student 1',
        email: 's1@example.com',
        phone: null,
        isActive: true,
        createdAt: new Date(),
        userRoles: [{ role: { name: 'STUDENT' } }],
        institutionMembership: null,
      },
    ]);
    const service = new AdminService({
      userProfile: { count, findMany },
    } as unknown as PrismaService);

    const res = await service.listUsers('stu', { page: 2, limit: 500 });
    expect(count).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 100,
        take: 100,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
    );
    expect(res).toMatchObject({
      total: 120,
      page: 2,
      limit: 100,
      totalPages: 2,
    });
  });

  it('paginates internal students and bounds unpaginated fallback to 200', async () => {
    const count = vi.fn().mockResolvedValue(75);
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new AdminService({
      trustedInstitutionStudent: { count, findMany },
    } as unknown as PrismaService);

    const paged = await service.listInternalStudents({
      query: 'ISAE',
      page: 2,
      limit: 25,
    });
    expect(paged).toMatchObject({
      total: 75,
      page: 2,
      limit: 25,
      totalPages: 3,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 25,
        take: 25,
      }),
    );

    findMany.mockClear();
    await service.listInternalStudents();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 200 }),
    );
  });

  it('paginates audit logs when page/limit provided', async () => {
    const count = vi.fn().mockResolvedValue(42);
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      adminAuditLog: { count, findMany },
    } as unknown as PrismaService;

    const auditService = new AuditLogService(prisma);
    const res = await auditService.list({
      module: 'ROLES',
      page: 2,
      limit: 25,
    });
    expect(res).toMatchObject({
      total: 42,
      page: 2,
      limit: 25,
      totalPages: 2,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { module: 'ROLES' },
        skip: 25,
        take: 25,
      }),
    );
  });

  it('uses database-side aggregate in getAdminResultsOverview', async () => {
    const aggregate = vi.fn().mockResolvedValue({
      _count: { _all: 10 },
      _avg: {
        totalMarksScored: 540,
        maxMarks: 720,
        accuracyPercentage: 82,
        physicsScore: 135,
        chemistryScore: 140,
        biologyScore: 265,
      },
      _max: { totalMarksScored: 690 },
    });
    const count = vi.fn().mockResolvedValue(8);
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      testResult: { aggregate, count, findMany },
    } as unknown as PrismaService;

    const res = await getAdminResultsOverview(prisma, { page: 2, limit: 25 });
    expect(aggregate).toHaveBeenCalledTimes(1);
    expect(count).toHaveBeenCalledWith({ where: { percentage: { gte: 50 } } });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 25, take: 25 }),
    );
    expect(res).toMatchObject({
      totalAttempts: 10,
      averageMarks: 540,
      highestMarks: 690,
      passPercentage: 80,
      pagination: { page: 2, limit: 25, total: 10, totalPages: 1 },
    });
  });

  it('uses database-side aggregate and bounded take:10 in computeStudentAnalytics', async () => {
    const testAttemptCount = vi.fn().mockResolvedValue(6);
    const testResultAggregate = vi.fn().mockResolvedValue({
      _count: { _all: 4 },
      _avg: {
        totalMarksScored: 520,
        percentage: 72.24,
        accuracyPercentage: 81.5,
        physicsScore: 130,
        chemistryScore: 135,
        biologyScore: 255,
      },
      _max: { totalMarksScored: 610 },
    });
    const testResultFindMany = vi.fn().mockResolvedValue([
      {
        attemptId: 'att-1',
        totalMarksScored: 610,
        maxMarks: 720,
        percentage: 84.72,
        accuracyPercentage: 89.1,
        calculatedAt: new Date('2026-11-28T10:00:00Z'),
        assessmentTest: { title: 'Grand Test 1', code: 'GT-01' },
      },
    ]);

    const service = new StudentDashboardService({
      testAttempt: { count: testAttemptCount },
      testResult: {
        aggregate: testResultAggregate,
        findMany: testResultFindMany,
      },
    } as unknown as PrismaService);

    const analytics = await service.computeStudentAnalytics('student-1');
    expect(testResultAggregate).toHaveBeenCalledTimes(1);
    expect(testResultFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 10 }),
    );
    expect(analytics.totalAttempts).toBe(6);
    expect(analytics.releasedResultsCount).toBe(4);
    expect(analytics.withheldResultsCount).toBe(2);
    expect(analytics.highestScore).toBe(610);
    expect(analytics.recentResults).toHaveLength(1);
  });
});
