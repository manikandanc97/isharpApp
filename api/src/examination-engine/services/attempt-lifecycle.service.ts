import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Optional,
} from '@nestjs/common';
import {
  ExamDeliveryMode,
  type Prisma,
  TestAttemptStatus,
} from '../../generated/prisma/client.js';
import { assertStudentLearningAccess } from '../../auth/student-learning-access.policy.js';
import {
  QUESTION_SNAPSHOT_VERSION,
  buildImmutableQuestionSnapshot,
  readQuestionSnapshot,
} from '../../common/utils/question-snapshot.util.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AutosaveAnswerDto } from '../dto/examination.dto.js';
import {
  createOptionMappings,
  generateSecureSeed,
  secureShuffle,
} from '../examination-randomization.helper.js';
import { formatSanitizedAttempt } from '../helpers/attempt-payload.helper.js';
import {
  assertAttemptOwnership,
  assertStudentProfileId,
  assertTestOpenForAttempt,
} from '../policies/attempt-access.policy.js';
import { AttemptSubmissionService } from './attempt-submission.service.js';

const OPTION_MAPPING_BATCH_SIZE = 500;

@Injectable()
export class AttemptLifecycleService {
  private readonly submission: AttemptSubmissionService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() submission?: AttemptSubmissionService,
  ) {
    this.submission = submission ?? new AttemptSubmissionService(prisma);
  }

  async startOrResumeAttempt(
    profileId: string | null,
    testId: string,
    clientInfo?: { ip?: string; userAgent?: string; isAdmin?: boolean },
  ) {
    assertStudentProfileId(profileId);

    const [test, existingInProgress] = await Promise.all([
      this.prisma.assessmentTest.findUnique({
        where: { id: testId },
        include: {
          testSeries: {
            select: {
              id: true,
              title: true,
              isActive: true,
              courseId: true,
            },
          },
        },
      }),
      this.findInProgressAttemptSummary(this.prisma, testId, profileId),
    ]);

    const now = new Date();
    assertTestOpenForAttempt(test, now);

    if (existingInProgress) {
      return this.resolveExistingAttempt(existingInProgress, test, now);
    }

    const [pastAttemptsCount, membership, testWithQuestions] = await Promise.all([
      this.prisma.testAttempt.count({
        where: {
          assessmentTestId: testId,
          studentProfileId: profileId,
        },
      }),
      this.prisma.institutionMembership.findUnique({
        where: { userId: profileId },
        select: {
          id: true,
          status: true,
          studentCategory: true,
          paymentStatus: true,
          paidAccessUntil: true,
        },
      }),
      this.prisma.assessmentTest.findUnique({
        where: { id: testId },
        select: {
          questions: {
            include: {
              question: {
                include: {
                  options: true,
                  courseSubject: { include: { subject: true } },
                  chapter: true,
                },
              },
            },
          },
        },
      }),
    ]);

    if (!clientInfo?.isAdmin) {
      assertStudentLearningAccess(membership);
    }

    if (pastAttemptsCount >= test.maxAttempts) {
      throw new BadRequestException(
        `You have reached the maximum allowed attempts (${test.maxAttempts}) for this examination`,
      );
    }

    const assignedQuestions = testWithQuestions?.questions ?? [];
    if (assignedQuestions.length === 0) {
      throw new BadRequestException('This test has no questions assigned yet');
    }

    if (
      typeof test.totalQuestions === 'number' &&
      assignedQuestions.length !== test.totalQuestions
    ) {
      throw new BadRequestException(
        `This test has an incomplete question set (${assignedQuestions.length} of ${test.totalQuestions} questions assigned) and cannot accept new attempts`,
      );
    }

    const randomSeed = generateSecureSeed();
    const durationMs = test.durationMinutes * 60 * 1000;
    const rawExpiresAt = new Date(now.getTime() + durationMs);
    const expiresAt =
      test.availableUntil && test.availableUntil < rawExpiresAt
        ? test.availableUntil
        : rawExpiresAt;

    const questionItems = test.randomizeQuestions
      ? secureShuffle(assignedQuestions)
      : [...assignedQuestions].sort((a, b) => a.position - b.position);

    type AttemptPayload = Awaited<ReturnType<typeof this.findAttemptWithQuestionsById>>;
    type TxStartResult =
      | { kind: 'created'; attempt: AttemptPayload }
      | { kind: 'reused'; summary: { id: string; expiresAt: Date } };

    let txResult: TxStartResult;
    try {
      txResult = await this.prisma.$transaction(async (tx): Promise<TxStartResult> => {
        const concurrentActive = await this.findInProgressAttemptSummary(
          tx,
          testId,
          profileId,
        );
        if (concurrentActive) {
          return { kind: 'reused', summary: concurrentActive };
        }

      const txAttemptCount = await tx.testAttempt.count({
        where: {
          assessmentTestId: testId,
          studentProfileId: profileId,
        },
      });
      if (txAttemptCount >= test.maxAttempts) {
        const committedActive = await this.findInProgressAttemptSummary(
          tx,
          testId,
          profileId,
        );
        if (committedActive) {
          return { kind: 'reused', summary: committedActive };
        }
        throw new BadRequestException(
          `You have reached the maximum allowed attempts (${test.maxAttempts}) for this examination`,
        );
      }

      const attempt = await tx.testAttempt.create({
        data: {
          assessmentTestId: testId,
          studentProfileId: profileId,
          membershipId: membership?.id || null,
          attemptNumber: txAttemptCount + 1,
          mode: ExamDeliveryMode.ONLINE,
          status: TestAttemptStatus.IN_PROGRESS,
          hasNegativeMarking: Boolean(test.hasNegativeMarking),
          startedAt: now,
          expiresAt,
          randomSeed,
          ipAddress: clientInfo?.ip || null,
          userAgent: clientInfo?.userAgent || null,
        },
      });

      const attemptQuestionsData: Array<{
        id: string;
        attemptId: string;
        questionId: string;
        position: number;
        section: string;
        correctMarks: number;
        negativeMarks: number;
        isDropped: boolean;
        questionSnapshot: Prisma.InputJsonValue;
        snapshotVersion: number;
      }> = [];
      const optionMappingsData: Array<{
        attemptQuestionId: string;
        canonicalOptionId: string;
        shuffledPosition: number;
        displayedLabel: string;
      }> = [];

      for (let i = 0; i < questionItems.length; i++) {
        const item = questionItems[i];
        const attemptQuestionId = randomUUID();
        const questionSnapshot = buildImmutableQuestionSnapshot(
          item.question,
          {
            correctMarks: item.correctMarks,
            negativeMarks: item.negativeMarks,
            hasNegativeMarking: Boolean(test.hasNegativeMarking),
          },
          now,
        );
        attemptQuestionsData.push({
          id: attemptQuestionId,
          attemptId: attempt.id,
          questionId: item.questionId,
          position: i + 1,
          section: item.section,
          correctMarks: item.correctMarks,
          negativeMarks: item.negativeMarks,
          isDropped: item.isDropped,
          questionSnapshot: questionSnapshot as unknown as Prisma.InputJsonValue,
          snapshotVersion: QUESTION_SNAPSHOT_VERSION,
        });

        const optionMappings = createOptionMappings(
          item.question.options,
          test.randomizeOptions,
        );
        for (const m of optionMappings) {
          optionMappingsData.push({
            attemptQuestionId,
            canonicalOptionId: m.canonicalOptionId,
            shuffledPosition: m.shuffledPosition,
            displayedLabel: m.displayedLabel,
          });
        }
      }

      if (attemptQuestionsData.length > 0) {
        await tx.attemptQuestion.createMany({
          data: attemptQuestionsData,
        });
      }

      for (
        let offset = 0;
        offset < optionMappingsData.length;
        offset += OPTION_MAPPING_BATCH_SIZE
      ) {
        await tx.attemptOptionMapping.createMany({
          data: optionMappingsData.slice(
            offset,
            offset + OPTION_MAPPING_BATCH_SIZE,
          ),
        });
      }

      // Construct the sanitized attempt graph in memory instead of re-fetching
      // 180 questions + 720 options + 720 option mappings from Postgres.
      const optionMappingsByAqId = new Map<string, typeof optionMappingsData>();
      for (const m of optionMappingsData) {
        let list = optionMappingsByAqId.get(m.attemptQuestionId);
        if (!list) {
          list = [];
          optionMappingsByAqId.set(m.attemptQuestionId, list);
        }
        list.push(m);
      }
      const itemsByQuestionId = new Map(
        questionItems.map((item) => [item.questionId, item]),
      );

      return {
        kind: 'created',
        attempt: {
          ...attempt,
          startedAt: attempt.startedAt ?? now,
          expiresAt: attempt.expiresAt ?? expiresAt,
          questions: attemptQuestionsData.map((aq) => ({
            ...aq,
            optionMappings: optionMappingsByAqId.get(aq.id) ?? [],
            question: itemsByQuestionId.get(aq.questionId)!.question,
          })),
          answers: [],
        } as unknown as AttemptPayload,
      };
      }, { timeout: 20_000, maxWait: 10_000 });
    } catch (err) {
      const prismaErr = err as { code?: string };
      if (prismaErr?.code === 'P2002') {
        const concurrentAttempt = await this.findInProgressAttemptSummary(
          this.prisma,
          testId,
          profileId,
        );
        if (concurrentAttempt) {
          return this.resolveExistingAttempt(concurrentAttempt, test, now);
        }
      }
      throw err;
    }

    if (txResult.kind === 'reused') {
      return this.resolveExistingAttempt(txResult.summary, test, now);
    }

    const createdAttempt = txResult.attempt;
    if (createdAttempt && createdAttempt.expiresAt < now) {
      return this.submission.autoSubmitExpiredAttempt(createdAttempt.id);
    }

    return formatSanitizedAttempt(createdAttempt!, test);
  }

  private findInProgressAttemptSummary(
    db: Pick<PrismaService, 'testAttempt'>,
    testId: string,
    profileId: string,
  ) {
    return db.testAttempt.findFirst({
      where: {
        assessmentTestId: testId,
        studentProfileId: profileId,
        status: TestAttemptStatus.IN_PROGRESS,
      },
      select: {
        id: true,
        expiresAt: true,
      },
    });
  }

  private async resolveExistingAttempt(
    existing: { id: string; expiresAt: Date; questions?: unknown[] },
    test: Parameters<typeof formatSanitizedAttempt>[1],
    now: Date,
  ) {
    if (existing.expiresAt < now) {
      return this.submission.autoSubmitExpiredAttempt(existing.id);
    }
    if (Array.isArray(existing.questions)) {
      return formatSanitizedAttempt(
        existing as unknown as Parameters<typeof formatSanitizedAttempt>[0],
        test,
      );
    }
    const fullAttempt = await this.findAttemptWithQuestionsById(existing.id);
    if (!fullAttempt) {
      throw new BadRequestException('Active attempt could not be loaded');
    }
    return formatSanitizedAttempt(fullAttempt, test);
  }

  private findAttemptWithQuestionsById(attemptId: string) {
    return this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          include: {
            optionMappings: { orderBy: { shuffledPosition: 'asc' } },
            question: {
              include: {
                options: true,
                courseSubject: { include: { subject: true } },
                chapter: true,
              },
            },
          },
        },
        answers: true,
      },
    });
  }

  private async tryGetAttemptResult(profileId: string, attemptId: string) {
    try {
      return await this.submission.getAttemptResult(profileId, attemptId);
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFoundException') {
        return undefined;
      }
      throw error;
    }
  }

  async getAttempt(profileId: string | null, attemptId: string) {
    assertStudentProfileId(profileId, 'Student profile required');

    const meta = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        studentProfileId: true,
        assessmentTestId: true,
        status: true,
        expiresAt: true,
      },
    });

    assertAttemptOwnership(meta, profileId);

    if (meta.status !== TestAttemptStatus.IN_PROGRESS) {
      const result = await this.tryGetAttemptResult(profileId, meta.id);
      return result !== undefined
        ? {
            attemptId: meta.id,
            testId: meta.assessmentTestId,
            status: meta.status,
            result,
          }
        : {
            attemptId: meta.id,
            testId: meta.assessmentTestId,
            status: meta.status,
          };
    }

    const now = new Date();
    if (meta.expiresAt < now) {
      await this.submission.autoSubmitExpiredAttempt(meta.id);
      const result = await this.tryGetAttemptResult(profileId, meta.id);
      return result !== undefined
        ? {
            attemptId: meta.id,
            testId: meta.assessmentTestId,
            status: TestAttemptStatus.EVALUATED,
            result,
          }
        : {
            attemptId: meta.id,
            testId: meta.assessmentTestId,
            status: TestAttemptStatus.EVALUATED,
          };
    }

    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessmentTest: true,
        questions: {
          orderBy: { position: 'asc' },
          include: {
            optionMappings: { orderBy: { shuffledPosition: 'asc' } },
            question: {
              include: {
                options: true,
                courseSubject: { include: { subject: true } },
                chapter: true,
              },
            },
          },
        },
        answers: true,
      },
    });

    assertAttemptOwnership(attempt, profileId);

    return formatSanitizedAttempt(attempt, attempt.assessmentTest);
  }

  async autosaveAnswer(
    profileId: string | null,
    attemptId: string,
    dto: AutosaveAnswerDto,
  ) {
    assertStudentProfileId(profileId, 'Student profile required');

    const [attempt, attemptQuestion] = await Promise.all([
      this.prisma.testAttempt.findUnique({
        where: { id: attemptId },
        select: {
          id: true,
          studentProfileId: true,
          status: true,
          expiresAt: true,
        },
      }),
      this.prisma.attemptQuestion.findUnique({
        where: {
          attemptId_questionId: {
            attemptId,
            questionId: dto.questionId,
          },
        },
        include: {
          question: { select: { type: true } },
          optionMappings: { select: { canonicalOptionId: true } },
        },
      }),
    ]);

    assertAttemptOwnership(attempt, profileId, 'Access denied');

    if (attempt.status !== TestAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Attempt is already submitted or closed');
    }

    const now = new Date();
    if (attempt.expiresAt.getTime() + 30_000 < now.getTime()) {
      await this.submission.autoSubmitExpiredAttempt(attemptId);
      throw new BadRequestException(
        'Examination time has expired. Attempt has been submitted.',
      );
    }

    if (!attemptQuestion) {
      throw new BadRequestException(
        'Question does not belong to this examination attempt',
      );
    }

    const snapshot = readQuestionSnapshot(
      (attemptQuestion as { questionSnapshot?: unknown }).questionSnapshot,
    );
    const questionType = snapshot?.type ?? attemptQuestion.question?.type;
    if (questionType === 'NUMERICAL' && dto.selectedOptionId) {
      throw new BadRequestException(
        'Numerical questions do not accept option selections',
      );
    }
    if (questionType && questionType !== 'NUMERICAL' && dto.numericalAnswer) {
      throw new BadRequestException(
        'Multiple-choice questions do not accept numerical answers',
      );
    }

    if (dto.selectedOptionId) {
      const allowedIds = new Set(
        (attemptQuestion.optionMappings ?? []).map((m) => m.canonicalOptionId),
      );
      if (allowedIds.size > 0) {
        if (!allowedIds.has(dto.selectedOptionId)) {
          throw new BadRequestException(
            'Selected option does not belong to this question',
          );
        }
      } else {
        const option = await this.prisma.questionOption.findFirst({
          where: { id: dto.selectedOptionId, questionId: dto.questionId },
          select: { id: true },
        });
        if (!option) {
          throw new BadRequestException(
            'Selected option does not belong to this question',
          );
        }
      }
    }

    const hasAnswerValue = Boolean(
      dto.selectedOptionId || dto.numericalAnswer?.trim(),
    );
    const clearingAnswer =
      dto.selectedOptionId === null || dto.numericalAnswer === null;

    const saved = await this.prisma.attemptAnswer.upsert({
      where: {
        attemptId_questionId: {
          attemptId,
          questionId: dto.questionId,
        },
      },
      create: {
        attemptId,
        questionId: dto.questionId,
        selectedOptionId: dto.selectedOptionId || null,
        numericalAnswer: dto.numericalAnswer?.trim() || null,
        isMarkedForReview: dto.isMarkedForReview ?? false,
        isVisited: dto.isVisited !== false,
        timeSpentSeconds: dto.timeSpentSeconds ?? 0,
        answeredAt: hasAnswerValue ? now : null,
      },
      update: {
        selectedOptionId:
          dto.selectedOptionId !== undefined ? dto.selectedOptionId : undefined,
        numericalAnswer:
          dto.numericalAnswer !== undefined
            ? dto.numericalAnswer?.trim() || null
            : undefined,
        isMarkedForReview:
          dto.isMarkedForReview !== undefined
            ? dto.isMarkedForReview
            : undefined,
        isVisited: dto.isVisited !== undefined ? dto.isVisited : undefined,
        timeSpentSeconds:
          dto.timeSpentSeconds !== undefined ? dto.timeSpentSeconds : undefined,
        answeredAt: hasAnswerValue ? now : clearingAnswer ? null : undefined,
      },
    });

    return {
      attemptId,
      questionId: dto.questionId,
      selectedOptionId: saved.selectedOptionId,
      numericalAnswer: saved.numericalAnswer,
      isMarkedForReview: saved.isMarkedForReview,
      isVisited: saved.isVisited,
      timeSpentSeconds: saved.timeSpentSeconds,
      savedAt: now.toISOString(),
    };
  }
}
