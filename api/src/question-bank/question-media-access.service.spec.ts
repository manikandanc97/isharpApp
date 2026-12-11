import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { QuestionMediaAccessService } from './question-media-access.service.js';

const VALID_PATH = 'questions/2026/11111111-1111-4111-8111-111111111111.png';
const SOLUTION_PATH = 'questions/2026/22222222-2222-4222-8222-222222222222.png';
const Q_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ATTEMPT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeService(overrides: {
  prisma?: Record<string, unknown>;
  tokenPayload?: { sub: string };
  profile?: Record<string, unknown> | null;
  demoSession?: { visitorId: string } | null;
}) {
  const prisma = (overrides.prisma ?? {}) as never;
  const tokenVerifier = {
    verify: vi.fn().mockResolvedValue(overrides.tokenPayload ?? { sub: 'auth-1' }),
  } as never;
  const studentAccess = {
    resolve: vi.fn().mockResolvedValue(overrides.profile ?? null),
  } as never;
  const demoOtpService = {
    resolveSession: vi.fn().mockResolvedValue(overrides.demoSession ?? null),
  } as never;

  return new QuestionMediaAccessService(
    prisma,
    tokenVerifier,
    studentAccess,
    demoOtpService,
  );
}

describe('QuestionMediaAccessService', () => {
  it('rejects path traversal and invalid object paths', async () => {
    const svc = makeService({});
    await expect(
      svc.authorizeMediaRequest({ headers: {} } as never, {
        path: '../secret.png',
        scope: 'admin',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      svc.authorizeMediaRequest({ headers: {} } as never, {
        path: 'questions/2026/foo.svg',
        scope: 'admin',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('denies anonymous requests to confidential scopes', async () => {
    const svc = makeService({});
    await expect(
      svc.authorizeMediaRequest({ headers: {} } as never, {
        path: VALID_PATH,
        scope: 'admin',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      svc.authorizeMediaRequest({ headers: {} } as never, {
        path: VALID_PATH,
        scope: 'dpp',
        questionId: Q_ID,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects revoked/pending student membership on DPP media', async () => {
    const svc = makeService({
      prisma: {
        institutionMembership: {
          findUnique: vi.fn().mockResolvedValue({
            status: 'PENDING',
            studentCategory: 'EXTERNAL',
            paymentStatus: 'PENDING',
            paidAccessUntil: null,
          }),
        },
      },
      profile: {
        id: 'prof-1',
        isActive: true,
        userRoles: [{ role: { name: 'STUDENT' } }],
        institutionMembership: {
          status: 'PENDING',
          studentCategory: 'EXTERNAL',
          paymentStatus: 'PENDING',
          paidAccessUntil: null,
        },
      },
    });

    await expect(
      svc.authorizeMediaRequest(
        { headers: { authorization: 'Bearer tok' } } as never,
        { path: VALID_PATH, scope: 'dpp', questionId: Q_ID },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('enforces cross-account attempt ownership and hides solution images before release', async () => {
    const svc = makeService({
      profile: {
        id: 'student-a',
        isActive: true,
        userRoles: [{ role: { name: 'STUDENT' } }],
        institutionMembership: {
          status: 'VERIFIED',
          studentCategory: 'INTERNAL',
          paymentStatus: 'NOT_REQUIRED',
          paidAccessUntil: null,
        },
      },
      prisma: {
        institutionMembership: {
          findUnique: vi.fn().mockResolvedValue({
            status: 'VERIFIED',
            studentCategory: 'INTERNAL',
            paymentStatus: 'NOT_REQUIRED',
            paidAccessUntil: null,
          }),
        },
        attemptQuestion: {
          findFirst: vi.fn().mockResolvedValue({
            questionSnapshot: {
              questionImageUrl: VALID_PATH,
              solutionImageUrl: SOLUTION_PATH,
              options: [],
            },
            attempt: {
              studentProfileId: 'student-b',
              status: 'SUBMITTED',
              assessmentTest: {
                isActive: true,
                isCancelled: false,
                showResultsImmediately: false,
                testSeries: { isActive: true },
              },
            },
            question: null,
          }),
        },
      },
    });

    await expect(
      svc.authorizeMediaRequest(
        { headers: { authorization: 'Bearer tok' } } as never,
        {
          path: VALID_PATH,
          scope: 'exam',
          attemptId: ATTEMPT_ID,
          questionId: Q_ID,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('protects solutionImageUrl during active exam and when showResultsImmediately is false', async () => {
    const svc = makeService({
      profile: {
        id: 'student-a',
        isActive: true,
        userRoles: [{ role: { name: 'STUDENT' } }],
        institutionMembership: {
          status: 'VERIFIED',
          studentCategory: 'INTERNAL',
          paymentStatus: 'NOT_REQUIRED',
          paidAccessUntil: null,
        },
      },
      prisma: {
        institutionMembership: {
          findUnique: vi.fn().mockResolvedValue({
            status: 'VERIFIED',
            studentCategory: 'INTERNAL',
            paymentStatus: 'NOT_REQUIRED',
            paidAccessUntil: null,
          }),
        },
        attemptQuestion: {
          findFirst: vi.fn().mockResolvedValue({
            questionSnapshot: {
              questionImageUrl: VALID_PATH,
              solutionImageUrl: SOLUTION_PATH,
              options: [],
            },
            attempt: {
              studentProfileId: 'student-a',
              status: 'SUBMITTED',
              assessmentTest: {
                isActive: true,
                isCancelled: false,
                showResultsImmediately: false,
                testSeries: { isActive: true },
              },
            },
            question: null,
          }),
        },
      },
    });

    await expect(
      svc.authorizeMediaRequest(
        { headers: { authorization: 'Bearer tok' } } as never,
        {
          path: VALID_PATH,
          scope: 'exam',
          attemptId: ATTEMPT_ID,
          questionId: Q_ID,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Submitted attempt cannot access scope=exam or scope=exam-result when withheld
    await expect(
      svc.authorizeMediaRequest(
        { headers: { authorization: 'Bearer tok' } } as never,
        {
          path: SOLUTION_PATH,
          scope: 'exam',
          attemptId: ATTEMPT_ID,
          questionId: Q_ID,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      svc.authorizeMediaRequest(
        { headers: { authorization: 'Bearer tok' } } as never,
        {
          path: SOLUTION_PATH,
          scope: 'exam-result',
          attemptId: ATTEMPT_ID,
          questionId: Q_ID,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('enforces demo session and blocks demo solution images before submission', async () => {
    const svc = makeService({
      demoSession: { visitorId: 'visitor-1' },
      prisma: {
        demoAttemptQuestion: {
          findFirst: vi.fn().mockResolvedValue({
            questionSnapshot: {
              questionImageUrl: VALID_PATH,
              solutionImageUrl: SOLUTION_PATH,
              options: [],
            },
            attempt: {
              visitorId: 'visitor-1',
              status: 'IN_PROGRESS',
              expiresAt: new Date(Date.now() + 60_000),
            },
            question: null,
          }),
        },
      },
    });

    await expect(
      svc.authorizeMediaRequest(
        { headers: { 'x-demo-session-token': 'demo-tok' } } as never,
        {
          path: VALID_PATH,
          scope: 'demo',
          attemptId: ATTEMPT_ID,
          questionId: Q_ID,
        },
      ),
    ).resolves.toBe(VALID_PATH);

    await expect(
      svc.authorizeMediaRequest(
        { headers: { 'x-demo-session-token': 'demo-tok' } } as never,
        {
          path: SOLUTION_PATH,
          scope: 'demo-result',
          attemptId: ATTEMPT_ID,
          questionId: Q_ID,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents deleting media that is still referenced by questions or snapshots', async () => {
    const svc = makeService({
      prisma: {
        question: { findFirst: vi.fn().mockResolvedValue({ id: Q_ID }) },
        questionOption: { findFirst: vi.fn().mockResolvedValue(null) },
        $queryRaw: vi.fn().mockResolvedValue([]),
      },
    });

    await expect(svc.assertMediaNotReferenced(VALID_PATH)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('filters referenced vs unreferenced paths in batch for orphan cleanup', async () => {
    const UNREF_PATH = 'questions/2026/33333333-3333-4333-8333-333333333333.png';
    const svc = makeService({
      prisma: {
        question: {
          findMany: vi.fn().mockResolvedValue([
            { questionImageUrl: VALID_PATH, solutionImageUrl: null },
          ]),
        },
        questionOption: { findMany: vi.fn().mockResolvedValue([]) },
        $queryRaw: vi.fn().mockResolvedValue([]),
      },
    });

    const result = await svc.filterUnreferencedMediaPaths([
      VALID_PATH,
      UNREF_PATH,
    ]);
    expect(result).toEqual({
      unreferenced: [UNREF_PATH],
      referenced: [VALID_PATH],
    });
  });
});
