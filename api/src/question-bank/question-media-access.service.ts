import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import { isRoleName } from '../auth/role.js';
import { StudentAccessResolver } from '../auth/student-access-resolver.service.js';
import {
  assertStudentLearningAccess,
  hasStudentLearningAccess,
} from '../auth/student-learning-access.policy.js';
import { SupabaseTokenVerifier } from '../auth/supabase-token-verifier.service.js';
import { DemoOtpService } from '../demo-test/demo-otp.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  extractQuestionMediaPath,
  isCanonicalQuestionMediaPath,
  type QuestionMediaScope,
} from './question-media-path.util.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADMIN_MEDIA_ROLES = new Set(['ADMIN', 'SUPERADMIN', 'QUESTION_MANAGER']);
const VALID_SCOPES = new Set<QuestionMediaScope>([
  'admin',
  'dpp',
  'exam',
  'exam-result',
  'demo',
  'demo-result',
]);

export interface MediaAuthorizeQuery {
  path: string;
  scope: QuestionMediaScope;
  questionId?: string;
  attemptId?: string;
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

@Injectable()
export class QuestionMediaAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenVerifier: SupabaseTokenVerifier,
    private readonly studentAccess: StudentAccessResolver,
    @Optional() private readonly demoOtpService?: DemoOtpService,
  ) {}

  private async authenticateBearerUser(
    request: Request,
  ): Promise<AuthenticatedRequest['user']> {
    const authorization = request.headers.authorization;
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);
    if (!match) {
      throw new UnauthorizedException('Bearer access token is required');
    }

    const payload = await this.tokenVerifier.verify(match[1]);
    const profile = await this.studentAccess.resolve(payload.sub!, payload);
    if (profile && !profile.isActive) {
      throw new ForbiddenException('User profile is inactive');
    }

    return {
      authUserId: payload.sub!,
      profileId: profile?.id ?? null,
      displayName: profile?.displayName ?? null,
      email: profile?.email ?? null,
      roles:
        profile?.userRoles.map(({ role }) => role.name).filter(isRoleName) ??
        [],
      studentAccess: profile?.institutionMembership
        ? {
            studentId: profile.institutionMembership.studentId,
            category: profile.institutionMembership.studentCategory,
            paymentStatus: profile.institutionMembership.paymentStatus,
            paidAccessUntil:
              profile.institutionMembership.paidAccessUntil?.toISOString() ??
              null,
            hasLearningAccess: hasStudentLearningAccess(
              profile.institutionMembership,
            ),
          }
        : null,
    };
  }

  private async assertActiveStudentMembership(
    user: AuthenticatedRequest['user'],
  ): Promise<string> {
    if (user.roles.includes('ADMIN') || user.roles.includes('SUPERADMIN')) {
      if (!user.profileId) {
        throw new ForbiddenException('An active user profile is required.');
      }
      return user.profileId;
    }
    if (!user.roles.includes('STUDENT') || !user.profileId) {
      throw new ForbiddenException('Student learning access is required.');
    }

    const membership = await this.prisma.institutionMembership.findUnique({
      where: { userId: user.profileId },
      select: {
        status: true,
        studentCategory: true,
        paymentStatus: true,
        paidAccessUntil: true,
      },
    });
    assertStudentLearningAccess(membership);
    return user.profileId;
  }

  private snapshotContainsMediaPath(
    snapshot: unknown,
    targetPath: string,
    includeSolution: boolean,
  ): boolean {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const snap = snapshot as {
      questionImageUrl?: string | null;
      solutionImageUrl?: string | null;
      options?: Array<{ imageUrl?: string | null }>;
    };

    if (extractQuestionMediaPath(snap.questionImageUrl) === targetPath) {
      return true;
    }
    if (
      includeSolution &&
      extractQuestionMediaPath(snap.solutionImageUrl) === targetPath
    ) {
      return true;
    }
    if (Array.isArray(snap.options)) {
      for (const opt of snap.options) {
        if (extractQuestionMediaPath(opt?.imageUrl) === targetPath) {
          return true;
        }
      }
    }
    return false;
  }

  async authorizeMediaRequest(
    request: Request,
    rawQuery: Record<string, unknown>,
  ): Promise<string> {
    const mediaPath =
      typeof rawQuery.path === 'string' ? rawQuery.path.trim() : '';
    if (!isCanonicalQuestionMediaPath(mediaPath)) {
      throw new BadRequestException('Invalid question media path.');
    }

    const rawScope =
      typeof rawQuery.scope === 'string' ? rawQuery.scope.trim() : '';
    if (!VALID_SCOPES.has(rawScope as QuestionMediaScope)) {
      throw new BadRequestException('Invalid question media scope.');
    }
    const scope = rawScope as QuestionMediaScope;

    const questionId =
      typeof rawQuery.questionId === 'string'
        ? rawQuery.questionId.trim()
        : undefined;
    const attemptId =
      typeof rawQuery.attemptId === 'string'
        ? rawQuery.attemptId.trim()
        : undefined;

    if (scope === 'admin') {
      const user = await this.authenticateBearerUser(request);
      if (!user.roles.some((r) => ADMIN_MEDIA_ROLES.has(r))) {
        throw new ForbiddenException('Admin question-bank role is required.');
      }
      return mediaPath;
    }

    if (scope === 'dpp') {
      const user = await this.authenticateBearerUser(request);
      await this.assertActiveStudentMembership(user);
      if (!questionId || !UUID_REGEX.test(questionId)) {
        throw new BadRequestException('Valid questionId is required.');
      }
      const now = new Date();
      const question = await this.prisma.question.findFirst({
        where: {
          id: questionId,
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
        select: { questionImageUrl: true },
      });
      if (
        !question ||
        extractQuestionMediaPath(question.questionImageUrl) !== mediaPath
      ) {
        throw new ForbiddenException('You do not have access to this question media.');
      }
      return mediaPath;
    }

    if (scope === 'exam' || scope === 'exam-result') {
      const user = await this.authenticateBearerUser(request);
      const isAdmin =
        user.roles.includes('ADMIN') || user.roles.includes('SUPERADMIN');
      const profileId = await this.assertActiveStudentMembership(user);
      if (
        !attemptId ||
        !UUID_REGEX.test(attemptId) ||
        !questionId ||
        !UUID_REGEX.test(questionId)
      ) {
        throw new BadRequestException('Valid attemptId and questionId are required.');
      }

      const attemptQuestion = await this.prisma.attemptQuestion.findFirst({
        where: { attemptId, questionId },
        select: {
          questionSnapshot: true,
          snapshotVersion: true,
          attempt: {
            select: {
              studentProfileId: true,
              status: true,
              expiresAt: true,
              assessmentTest: {
                select: {
                  isActive: true,
                  isCancelled: true,
                  scheduledAt: true,
                  availableUntil: true,
                  showResultsImmediately: true,
                  testSeries: { select: { isActive: true } },
                },
              },
            },
          },
          question: {
            select: {
              questionImageUrl: true,
              solutionImageUrl: true,
              options: { select: { imageUrl: true } },
            },
          },
        },
      });

      if (!attemptQuestion) {
        throw new NotFoundException('Examination question media not found.');
      }
      if (!isAdmin && attemptQuestion.attempt.studentProfileId !== profileId) {
        throw new ForbiddenException('You do not own this examination attempt.');
      }

      const now = new Date();
      const includeSolution = scope === 'exam-result';
      if (scope === 'exam') {
        const test = attemptQuestion.attempt.assessmentTest;
        if (!isAdmin) {
          if (
            attemptQuestion.attempt.status !== 'IN_PROGRESS' ||
            attemptQuestion.attempt.expiresAt < now
          ) {
            throw new ForbiddenException('Examination attempt is no longer active.');
          }
          if (
            !test.isActive ||
            test.isCancelled ||
            !test.testSeries.isActive ||
            (test.scheduledAt && test.scheduledAt > now) ||
            (test.availableUntil && test.availableUntil < now)
          ) {
            throw new ForbiddenException('Examination media is unavailable.');
          }
        }
      } else {
        const status = attemptQuestion.attempt.status;
        if (
          status !== 'SUBMITTED' &&
          status !== 'EVALUATED' &&
          status !== 'TIMED_OUT'
        ) {
          throw new ForbiddenException('Results are not available yet.');
        }
        if (
          !isAdmin &&
          !attemptQuestion.attempt.assessmentTest.showResultsImmediately
        ) {
          throw new ForbiddenException('Result review is withheld for this test.');
        }
      }

      if (
        (attemptQuestion.snapshotVersion ?? 0) > 0 &&
        !attemptQuestion.questionSnapshot
      ) {
        throw new ForbiddenException('Examination snapshot is unavailable.');
      }

      const matched = attemptQuestion.questionSnapshot
        ? this.snapshotContainsMediaPath(
            attemptQuestion.questionSnapshot,
            mediaPath,
            includeSolution,
          )
        : this.snapshotContainsMediaPath(
            attemptQuestion.question,
            mediaPath,
            includeSolution,
          );
      if (!matched) {
        throw new ForbiddenException('Requested media is not authorized for this attempt.');
      }
      return mediaPath;
    }

    // scope === 'demo' || scope === 'demo-result'
    if (!this.demoOtpService) {
      throw new ForbiddenException('Demo media service is unavailable.');
    }
    if (
      !attemptId ||
      !UUID_REGEX.test(attemptId) ||
      !questionId ||
      !UUID_REGEX.test(questionId)
    ) {
      throw new BadRequestException('Valid attemptId and questionId are required.');
    }

    const headerToken = request.headers['x-demo-session-token'];
    const rawToken =
      typeof headerToken === 'string' && headerToken.trim()
        ? headerToken.trim()
        : parseCookieValue(request.headers.cookie, 'isharp_demo_session');
    const session = await this.demoOtpService.resolveSession(rawToken);
    if (!session) {
      throw new UnauthorizedException(
        'Mobile OTP verification is required to access demo media.',
      );
    }

    const demoAq = await this.prisma.demoAttemptQuestion.findFirst({
      where: { attemptId, questionId },
      select: {
        questionSnapshot: true,
        attempt: {
          select: {
            visitorId: true,
            status: true,
            expiresAt: true,
          },
        },
        question: {
          select: {
            questionImageUrl: true,
            solutionImageUrl: true,
            options: { select: { imageUrl: true } },
          },
        },
      },
    });
    if (!demoAq) {
      throw new NotFoundException('Demo question media not found.');
    }
    if (demoAq.attempt.visitorId !== session.visitorId) {
      throw new ForbiddenException('You do not have access to this demo attempt.');
    }

    const includeSolution = scope === 'demo-result';
    if (includeSolution) {
      const isFinished =
        demoAq.attempt.status === 'SUBMITTED' ||
        demoAq.attempt.status === 'EXPIRED' ||
        (demoAq.attempt.status === 'IN_PROGRESS' &&
          new Date() > demoAq.attempt.expiresAt);
      if (!isFinished) {
        throw new ForbiddenException('Demo solution media is protected until submission.');
      }
    }

    const matched = demoAq.questionSnapshot
      ? this.snapshotContainsMediaPath(
          demoAq.questionSnapshot,
          mediaPath,
          includeSolution,
        )
      : this.snapshotContainsMediaPath(
          demoAq.question,
          mediaPath,
          includeSolution,
        );
    if (!matched) {
      throw new ForbiddenException('Requested media is not authorized for this demo attempt.');
    }

    return mediaPath;
  }

  async assertMediaNotReferenced(mediaPath: string): Promise<void> {
    if (!isCanonicalQuestionMediaPath(mediaPath)) {
      throw new BadRequestException('Invalid question media path.');
    }

    const [questionRef, optionRef, attemptSnapRef, demoSnapRef] =
      await Promise.all([
        this.prisma.question.findFirst({
          where: {
            OR: [
              { questionImageUrl: { endsWith: mediaPath } },
              { solutionImageUrl: { endsWith: mediaPath } },
            ],
          },
          select: { id: true },
        }),
        this.prisma.questionOption.findFirst({
          where: { imageUrl: { endsWith: mediaPath } },
          select: { id: true },
        }),
        this.prisma.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "attempt_questions"
          WHERE "question_snapshot"::text LIKE ${`%${mediaPath}%`}
          LIMIT 1
        `,
        this.prisma.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "demo_attempt_questions"
          WHERE "question_snapshot"::text LIKE ${`%${mediaPath}%`}
          LIMIT 1
        `,
      ]);

    if (questionRef || optionRef || attemptSnapRef.length > 0 || demoSnapRef.length > 0) {
      throw new ConflictException(
        'Cannot delete question media that is still referenced by questions or historical snapshots.',
      );
    }
  }

  async filterUnreferencedMediaPaths(
    mediaPaths: string[],
  ): Promise<{ unreferenced: string[]; referenced: string[] }> {
    const uniquePaths = Array.from(
      new Set(mediaPaths.map((p) => p.trim()).filter(Boolean)),
    );
    for (const mediaPath of uniquePaths) {
      if (!isCanonicalQuestionMediaPath(mediaPath)) {
        throw new BadRequestException(`Invalid question media path: ${mediaPath}`);
      }
    }
    if (uniquePaths.length === 0) {
      return { unreferenced: [], referenced: [] };
    }

    const likePatterns = uniquePaths.map((p) => `%${p}%`);
    const [questionRows, optionRows, attemptSnapRows, demoSnapRows] =
      await Promise.all([
        this.prisma.question.findMany({
          where: {
            OR: uniquePaths.flatMap((mediaPath) => [
              { questionImageUrl: { endsWith: mediaPath } },
              { solutionImageUrl: { endsWith: mediaPath } },
            ]),
          },
          select: { questionImageUrl: true, solutionImageUrl: true },
        }),
        this.prisma.questionOption.findMany({
          where: {
            OR: uniquePaths.map((mediaPath) => ({
              imageUrl: { endsWith: mediaPath },
            })),
          },
          select: { imageUrl: true },
        }),
        this.prisma.$queryRaw<Array<{ snapshot_text: string }>>`
          SELECT "question_snapshot"::text AS snapshot_text
          FROM "attempt_questions"
          WHERE "question_snapshot"::text LIKE ANY(${likePatterns})
        `,
        this.prisma.$queryRaw<Array<{ snapshot_text: string }>>`
          SELECT "question_snapshot"::text AS snapshot_text
          FROM "demo_attempt_questions"
          WHERE "question_snapshot"::text LIKE ANY(${likePatterns})
        `,
      ]);

    const referencedSet = new Set<string>();
    const markIfMatched = (value: string | null | undefined) => {
      if (!value) return;
      for (const mediaPath of uniquePaths) {
        if (value.endsWith(mediaPath) || value.includes(mediaPath)) {
          referencedSet.add(mediaPath);
        }
      }
    };

    for (const row of questionRows) {
      markIfMatched(row.questionImageUrl);
      markIfMatched(row.solutionImageUrl);
    }
    for (const row of optionRows) {
      markIfMatched(row.imageUrl);
    }
    for (const row of attemptSnapRows) {
      markIfMatched(row.snapshot_text);
    }
    for (const row of demoSnapRows) {
      markIfMatched(row.snapshot_text);
    }

    return {
      unreferenced: uniquePaths.filter((p) => !referencedSet.has(p)),
      referenced: uniquePaths.filter((p) => referencedSet.has(p)),
    };
  }
}
