import { BadRequestException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestAttemptStatus } from './generated/prisma/client.js';
import {
  deleteAdminRoleRecord,
  getAdminResultsOverview,
  updateSystemSettingsRecord,
} from './admin/admin-system.helper.js';
import { resolveDemoOtpRuntimeConfig } from './demo-test/demo-otp-provider.js';
import { DemoOtpService } from './demo-test/demo-otp.service.js';
import {
  parseAnswerKeyAuditDto,
  parseAutosaveAnswerDto,
  parseSubmitAttemptDto,
} from './examination-engine/dto/examination.dto.js';
import { ExaminationEngineService } from './examination-engine/examination-engine.service.js';
import { ProfilesService } from './profiles/profiles.service.js';
import { persistQuestionRecord } from './question-bank/question-persistence.helper.js';
import { StudentTestQueryService } from './student-portal/services/student-test-query.service.js';
import { TestQuestionAssignmentService } from './test-series/services/test-question-assignment.service.js';

describe('Phase 1 Enterprise Consistency Remediation Regression Suite', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  describe('EXAM-001 / EXAM-003 / EXAM-004: Examination Auth, Lifecycle & Result Visibility', () => {
    function buildExamPrisma() {
      const mockPrisma: any = {
        assessmentTest: { findUnique: vi.fn() },
        institutionMembership: { findUnique: vi.fn() },
        testAttempt: {
          findFirst: vi.fn(),
          findUnique: vi.fn(),
          count: vi.fn(),
          create: vi.fn(),
          update: vi.fn(),
          updateMany: vi.fn(),
        },
        attemptQuestion: {
          createMany: vi.fn(),
          findUnique: vi.fn(),
        },
        attemptOptionMapping: { createMany: vi.fn() },
        questionOption: { findFirst: vi.fn() },
        attemptAnswer: { upsert: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() },
        testResult: { upsert: vi.fn(), findUnique: vi.fn() },
        $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      };
      return mockPrisma;
    }

    it('blocks pending/unpaid external student from starting an examination', async () => {
      const prisma = buildExamPrisma();
      prisma.assessmentTest.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        isActive: true,
        isCancelled: false,
        scheduledAt: null,
        availableUntil: null,
        maxAttempts: 1,
        durationMinutes: 180,
        totalQuestions: 1,
        testSeries: { isActive: true },
        questions: [{ questionId: 'q-1', position: 1, section: 'A', correctMarks: 4, negativeMarks: 1, isDropped: false, question: { options: [] } }],
      });
      prisma.testAttempt.findFirst.mockResolvedValue(null);
      prisma.testAttempt.count.mockResolvedValue(0);
      prisma.institutionMembership.findUnique.mockResolvedValue({
        id: 'mem-1',
        status: 'PENDING',
        studentCategory: 'EXTERNAL',
        paymentStatus: 'PENDING',
        paidAccessUntil: null,
      });

      const engine = new ExaminationEngineService(prisma);
      await expect(
        engine.startOrResumeAttempt('student-1', '11111111-1111-4111-8111-111111111111'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('returns closed status without questions when refreshing a completed attempt', async () => {
      const prisma = buildExamPrisma();
      prisma.testAttempt.findUnique.mockResolvedValue({
        id: 'att-closed',
        assessmentTestId: 'test-1',
        studentProfileId: 'student-1',
        status: TestAttemptStatus.EVALUATED,
        expiresAt: new Date(Date.now() + 60_000),
        assessmentTest: { id: 'test-1' },
        questions: [{ id: 'aq-1' }],
        answers: [],
      });

      const engine = new ExaminationEngineService(prisma);
      const res = (await engine.getAttempt('student-1', 'att-closed')) as any;
      expect(res).toEqual({
        attemptId: 'att-closed',
        testId: 'test-1',
        status: TestAttemptStatus.EVALUATED,
      });
      expect(res.questions).toBeUndefined();
    });

    it('handles concurrent submit atomically via updateMany', async () => {
      const prisma = buildExamPrisma();
      const attempt = {
        id: 'att-1',
        assessmentTestId: 'test-1',
        studentProfileId: 'student-1',
        status: TestAttemptStatus.IN_PROGRESS,
        startedAt: new Date(Date.now() - 10_000),
        expiresAt: new Date(Date.now() + 60_000),
        assessmentTest: { hasNegativeMarking: true, showResultsImmediately: false },
        questions: [],
        answers: [],
      };
      prisma.testAttempt.findUnique.mockResolvedValue(attempt);
      prisma.testAttempt.updateMany.mockResolvedValue({ count: 0 });
      prisma.testResult.findUnique.mockResolvedValue({
        attemptId: 'att-1',
        studentProfileId: 'student-1',
        totalMarksScored: 0,
        maxMarks: 720,
        percentage: 0,
        accuracyPercentage: 0,
        correctCount: 0,
        incorrectCount: 0,
        unansweredCount: 0,
        calculatedAt: new Date(),
        assessmentTest: {
          id: 'test-1',
          title: 'Test',
          code: 'T-1',
          showResultsImmediately: false,
          totalMarks: 720,
        },
        attempt: { status: TestAttemptStatus.EVALUATED, questions: [], answers: [] },
      });

      const engine = new ExaminationEngineService(prisma);
      const res = (await engine.submitAttempt('student-1', 'att-1')) as any;
      expect(prisma.testResult.upsert).not.toHaveBeenCalled();
      expect(res.resultsWithheld).toBe(true);
      expect(res.score).toBeUndefined();
    });

    it('rejects invalid option selection and clears answeredAt when option is nulled', async () => {
      const prisma = buildExamPrisma();
      prisma.testAttempt.findUnique.mockResolvedValue({
        id: 'att-1',
        studentProfileId: 'student-1',
        status: TestAttemptStatus.IN_PROGRESS,
        expiresAt: new Date(Date.now() + 60_000),
      });
      prisma.attemptQuestion.findUnique.mockResolvedValue({
        attemptId: 'att-1',
        questionId: 'q-1',
        question: { type: 'SINGLE_CORRECT' },
        optionMappings: [{ canonicalOptionId: 'opt-valid' }],
      });
      prisma.attemptAnswer.upsert.mockResolvedValue({
        selectedOptionId: null,
        numericalAnswer: null,
        isMarkedForReview: false,
        isVisited: true,
        timeSpentSeconds: 12,
      });

      const engine = new ExaminationEngineService(prisma);
      await expect(
        engine.autosaveAnswer('student-1', 'att-1', {
          questionId: 'q-1',
          selectedOptionId: 'opt-foreign',
        }),
      ).rejects.toThrow(BadRequestException);

      await engine.autosaveAnswer('student-1', 'att-1', {
        questionId: 'q-1',
        selectedOptionId: null,
      });
      expect(prisma.attemptAnswer.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            selectedOptionId: null,
            answeredAt: null,
          }),
        }),
      );
    });
  });

  describe('QB-001: Historical Question Option Preservation', () => {
    it('updates options in-place for referenced questions and rejects answer-key changes', async () => {
      const existingOpts = [
        { id: 'opt-uuid-1', position: 1, isCorrect: true },
        { id: 'opt-uuid-2', position: 2, isCorrect: false },
      ];
      const tx: any = {
        question: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'q-existing',
            externalId: 'EXT-1',
            type: 'SINGLE_CORRECT',
            numericalAnswer: null,
          }),
          update: vi.fn().mockResolvedValue({ id: 'q-existing', externalId: 'EXT-1' }),
        },
        attemptQuestion: { count: vi.fn().mockResolvedValue(3) },
        demoAttemptQuestion: { count: vi.fn().mockResolvedValue(0) },
        questionOption: {
          findMany: vi.fn().mockResolvedValue(existingOpts),
          update: vi.fn().mockResolvedValue({}),
          deleteMany: vi.fn(),
          createMany: vi.fn(),
        },
      };
      const prisma: any = {
        courseSubject: {
          findFirst: vi.fn().mockResolvedValue({ id: 'cs-1', chapters: [] }),
        },
        $transaction: vi.fn(async (cb) => cb(tx)),
      };

      await persistQuestionRecord(prisma, 'admin-1', {
        id: 'q-existing',
        subjectCode: 'PHYSICS',
        type: 'SINGLE_CORRECT',
        textEn: 'Updated wording',
        solutionEn: 'Updated solution',
        options: [
          { label: '1', textEn: 'Opt 1 updated', isCorrect: true },
          { label: '2', textEn: 'Opt 2 updated', isCorrect: false },
        ],
      }, { skipReturnDetails: true });

      expect(tx.questionOption.deleteMany).not.toHaveBeenCalled();
      expect(tx.questionOption.update).toHaveBeenCalledTimes(2);
      expect(tx.questionOption.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'opt-uuid-1' } }),
      );

      await expect(
        persistQuestionRecord(prisma, 'admin-1', {
          id: 'q-existing',
          subjectCode: 'PHYSICS',
          type: 'SINGLE_CORRECT',
          textEn: 'Updated wording',
          solutionEn: 'Updated solution',
          options: [
            { label: '1', textEn: 'Opt 1', isCorrect: false },
            { label: '2', textEn: 'Opt 2', isCorrect: true },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('EXAM-005: Reject Unsupported MULTIPLE_CORRECT Assignment', () => {
    it('blocks assigning MULTIPLE_CORRECT questions to AssessmentTest', async () => {
      const prisma: any = {
        assessmentTest: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'test-1',
            correctMarks: 4,
            negativeMarks: 1,
            _count: { attempts: 0 },
          }),
        },
        question: {
          findMany: vi.fn().mockResolvedValue([
            { id: 'q-mc', externalId: 'NEET-MC-1', type: 'MULTIPLE_CORRECT', isActive: true },
          ]),
        },
      };

      const service = new TestQuestionAssignmentService(prisma);
      await expect(
        service.setTestQuestions('test-1', {
          questions: [{ questionId: 'q-mc', position: 1 }],
        }),
      ).rejects.toThrow(/MULTIPLE_CORRECT/);
    });
  });

  describe('AUTH-001: Role Escalation, System Role Protection & Persistence', () => {
    it('prevents ADMIN from assigning SUPERADMIN and blocks revoking last SUPERADMIN', async () => {
      const prisma: any = {
        userProfile: {
          findUnique: vi.fn().mockResolvedValue({
            userRoles: [{ role: { name: 'STUDENT' } }],
          }),
        },
        role: {
          findUnique: vi.fn().mockResolvedValue({ id: 'role-sa', name: 'SUPERADMIN' }),
        },
        userRole: {
          count: vi.fn().mockResolvedValue(1),
        },
      };

      const profiles = new ProfilesService(prisma);
      await expect(
        profiles.assignRole(
          {
            authUserId: 'a1',
            profileId: 'admin-1',
            displayName: 'Admin',
            email: 'admin@isharp.in',
            roles: ['ADMIN'],
            studentAccess: null,
          },
          'target-1',
          'SUPERADMIN',
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        profiles.revokeRole(
          {
            authUserId: 'sa1',
            profileId: 'sa-1',
            displayName: 'SA',
            email: 'sa@isharp.in',
            roles: ['SUPERADMIN'],
            studentAccess: null,
          },
          'sa-2',
          'SUPERADMIN',
        ),
      ).rejects.toThrow(/last superadmin/);
    });

    it('persists settings, protects system roles, and computes real results', async () => {
      const prisma: any = {
        systemSetting: {
          upsert: vi.fn().mockResolvedValue({
            institutionName: 'I-SHARP Academy',
            defaultPositiveMarks: 4,
          }),
        },
        adminAuditLog: { create: vi.fn().mockResolvedValue({}) },
        role: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'r-admin',
            name: 'ADMIN',
            isSystem: true,
            _count: { userRoles: 2 },
          }),
        },
        testResult: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      };

      const actor = {
        authUserId: 'sa',
        profileId: 'sa-1',
        displayName: 'SA',
        email: 'sa@isharp.in',
        roles: ['SUPERADMIN' as const],
        studentAccess: null,
      };

      await updateSystemSettingsRecord(
        prisma,
        actor,
        { defaultPositiveMarks: 4 },
        undefined,
        {
          record: async (input: unknown, tx?: { adminAuditLog?: { create?: (arg: unknown) => Promise<unknown> } }) =>
            tx?.adminAuditLog?.create?.({ data: input }),
        } as never,
      );
      expect(prisma.systemSetting.upsert).toHaveBeenCalled();
      expect(prisma.adminAuditLog.create).toHaveBeenCalled();

      await expect(deleteAdminRoleRecord(prisma, actor, 'r-admin')).rejects.toThrow(
        ForbiddenException,
      );

      const results = await getAdminResultsOverview(prisma);
      expect(results.totalAttempts).toBe(0);
      expect(results.leaderboard).toEqual([]);
    });
  });

  describe('DEMO-001: Demo OTP Production Restrictions & Session Revocation', () => {
    it('disables mock OTP in production/deployed environments and revokes sessions on logout', async () => {
      process.env.NODE_ENV = 'production';
      delete process.env.DEMO_OTP_SECRET;
      delete process.env.DEMO_VISITOR_SECRET;
      delete process.env.SUPABASE_JWT_SECRET;

      const config = resolveDemoOtpRuntimeConfig();
      expect(config.isMockMode).toBe(false);
      expect(config.isAvailable).toBe(false);

      const prisma: any = {
        demoAccessSession: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      };
      const otpService = new DemoOtpService(prisma, {
        method: 'MOCK',
        isMock: true,
        sendOtp: vi.fn(),
      } as any);

      await expect(
        otpService.requestOtp({ phone: '9876543210' }),
      ).rejects.toThrow(ServiceUnavailableException);

      const revoked = await otpService.revokeSession('raw-demo-token');
      expect(revoked).toEqual({ revoked: true });
      expect(prisma.demoAccessSession.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ revokedAt: expect.any(Date) }),
        }),
      );
    });
  });

  describe('Task 8: Runtime DTO Validation', () => {
    it('validates autosave, submit, and answer-key audit payloads', () => {
      expect(() => parseAutosaveAnswerDto({ questionId: 'not-a-uuid' })).toThrow(
        BadRequestException,
      );
      expect(() =>
        parseAutosaveAnswerDto({
          questionId: '11111111-1111-4111-8111-111111111111',
          timeSpentSeconds: -5,
        }),
      ).toThrow(BadRequestException);
      expect(() => parseSubmitAttemptDto({ timeSpentSeconds: 'abc' })).toThrow(
        BadRequestException,
      );
      expect(() =>
        parseAnswerKeyAuditDto({
          questionId: '11111111-1111-4111-8111-111111111111',
          changeType: 'INVALID',
          newKey: 'x',
          reason: 'y',
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('Phase 1.5: Hidden Result Leak Prevention in Student Portal Query', () => {
    it('sets latestResult to null when showResultsImmediately is false', async () => {
      const prisma: any = {
        assessmentTest: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'test-hidden-1',
              code: 'HIDDEN-1',
              title: 'Hidden Result Test',
              description: null,
              testType: 'FULL_SYLLABUS',
              durationMinutes: 180,
              totalMarks: 720,
              totalQuestions: 1,
              passingMarks: null,
              hasNegativeMarking: true,
              correctMarks: 4,
              negativeMarks: 1,
              maxAttempts: 1,
              showResultsImmediately: false,
              instructionsEn: null,
              instructionsTa: null,
              scheduledAt: null,
              availableUntil: null,
              category: { id: 'cat-1', name: 'Full' },
              testSeries: { id: 'ser-1', title: 'Series 1', slug: 's1', category: { id: 'cat-1', name: 'Full' } },
              questions: [],
              attempts: [
                {
                  id: 'att-1',
                  attemptNumber: 1,
                  status: TestAttemptStatus.EVALUATED,
                  startedAt: new Date(),
                  submittedAt: new Date(),
                  expiresAt: new Date(),
                  result: {
                    totalMarksScored: 680,
                    maxMarks: 720,
                    percentage: 94.4,
                    accuracyPercentage: 95.0,
                  },
                },
              ],
              _count: { questions: 1 },
            },
          ]),
        },
      };

      const queryService = new StudentTestQueryService(prisma);
      const tests = await queryService.getPublishedAssessmentTests('student-1');
      expect(tests).toHaveLength(1);
      expect(tests[0].availabilityStatus).toBe('COMPLETED');
      expect(tests[0].latestResult).toBeNull();
    });
  });
});
