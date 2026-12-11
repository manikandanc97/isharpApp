import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TestAttemptStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { SubmitAttemptDto } from '../dto/examination.dto.js';
import { evaluateStudentAttempt } from '../examination-evaluation.helper.js';
import { formatAttemptResultResponse } from '../helpers/attempt-payload.helper.js';
import {
  batchUpdateEvaluatedAnswerScores,
  buildAttemptQuestionEvalInputs,
  buildTestResultPersistencePayload,
  type EvaluatableAttemptQuestion,
  type ExistingAttemptAnswerRef,
} from '../helpers/test-evaluation.helper.js';
import {
  assertAttemptOwnership,
  assertStudentProfileId,
} from '../policies/attempt-access.policy.js';

@Injectable()
export class AttemptSubmissionService {
  constructor(private readonly prisma: PrismaService) {}

  async submitAttempt(
    profileId: string | null,
    attemptId: string,
    dto?: SubmitAttemptDto,
  ) {
    assertStudentProfileId(profileId, 'Student profile required');

    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessmentTest: true,
        questions: {
          orderBy: { position: 'asc' },
          include: {
            question: {
              include: {
                options: { orderBy: { position: 'asc' } },
                courseSubject: { include: { subject: true } },
              },
            },
          },
        },
        answers: true,
      },
    });

    assertAttemptOwnership(attempt, profileId, 'Access denied');

    if (
      attempt.status === TestAttemptStatus.SUBMITTED ||
      attempt.status === TestAttemptStatus.EVALUATED
    ) {
      return this.getAttemptResult(profileId, attemptId);
    }

    const now = new Date();
    const durationSeconds =
      dto?.timeSpentSeconds ??
      Math.max(
        0,
        Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000),
      );

    const finalized = await this.evaluateAndFinalizeAttempt(
      attempt,
      now,
      durationSeconds,
    );
    if (
      !finalized ||
      !attempt.assessmentTest?.id ||
      !attempt.assessmentTest?.code
    ) {
      return this.getAttemptResult(profileId, attemptId);
    }

    const evaluatedAnswersByQ = new Map(
      finalized.evaluation.answers.map((a) => [a.questionId, a]),
    );
    const existingAnswersByQ = new Map(
      attempt.answers.map((a) => [a.questionId, a]),
    );
    const mergedAnswers = attempt.questions.map((aq) => {
      const existing = existingAnswersByQ.get(aq.questionId);
      const evalAns = evaluatedAnswersByQ.get(aq.questionId);
      return {
        questionId: aq.questionId,
        selectedOptionId: existing?.selectedOptionId ?? null,
        isCorrect: evalAns?.isCorrect ?? false,
        marksAwarded: evalAns?.marksAwarded ?? 0,
      };
    });

    return formatAttemptResultResponse({
      attemptId: attempt.id,
      assessmentTest: attempt.assessmentTest,
      attempt: {
        ...attempt,
        status: TestAttemptStatus.EVALUATED,
        answers: mergedAnswers,
      },
      ...finalized.evaluation,
      calculatedAt: now,
    });
  }

  async autoSubmitExpiredAttempt(attemptId: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessmentTest: true,
        questions: {
          orderBy: { position: 'asc' },
          include: {
            question: {
              include: {
                options: { orderBy: { position: 'asc' } },
                courseSubject: { include: { subject: true } },
              },
            },
          },
        },
        answers: true,
      },
    });

    if (!attempt) return null;
    return this.evaluateAndFinalizeAttempt(
      attempt,
      attempt.expiresAt,
      attempt.assessmentTest.durationMinutes * 60,
    );
  }

  async evaluateAndFinalizeAttempt(
    attempt: {
      id: string;
      assessmentTestId: string;
      studentProfileId: string;
      hasNegativeMarking?: boolean;
      assessmentTest: {
        hasNegativeMarking: boolean;
        showResultsImmediately: boolean;
      };
      questions: EvaluatableAttemptQuestion[];
      answers: ExistingAttemptAnswerRef[];
    },
    submittedAt: Date,
    durationSeconds: number,
  ) {
    const answersByQ = new Map<string, ExistingAttemptAnswerRef>(
      attempt.answers.map((a) => [a.questionId, a]),
    );

    const evalInputs = buildAttemptQuestionEvalInputs(
      attempt.questions,
      answersByQ,
    );

    const evaluation = evaluateStudentAttempt(
      evalInputs,
      attempt.hasNegativeMarking ?? attempt.assessmentTest.hasNegativeMarking,
    );

    return this.prisma.$transaction(async (tx) => {
      if (typeof tx.testAttempt?.updateMany === 'function') {
        const claimed = await tx.testAttempt.updateMany({
          where: {
            id: attempt.id,
            status: TestAttemptStatus.IN_PROGRESS,
          },
          data: {
            status: TestAttemptStatus.EVALUATED,
            submittedAt,
            durationSeconds,
            totalScore: evaluation.totalMarksScored,
          },
        });
        if (claimed.count === 0) {
          return null;
        }
      } else {
        await tx.testAttempt.update({
          where: { id: attempt.id },
          data: {
            status: TestAttemptStatus.EVALUATED,
            submittedAt,
            durationSeconds,
            totalScore: evaluation.totalMarksScored,
          },
        });
      }

      const existingEvaluated = evaluation.answers.filter((a) =>
        answersByQ.has(a.questionId),
      );
      const missingEvaluated = evaluation.answers.filter(
        (a) => !answersByQ.has(a.questionId),
      );

      if (existingEvaluated.length > 0) {
        await batchUpdateEvaluatedAnswerScores(tx, attempt.id, existingEvaluated);
      }

      if (missingEvaluated.length > 0) {
        await tx.attemptAnswer.createMany({
          data: missingEvaluated.map((a) => ({
            attemptId: attempt.id,
            questionId: a.questionId,
            isCorrect: a.isCorrect,
            marksAwarded: a.marksAwarded,
            isVisited: true,
          })),
          skipDuplicates: true,
        });
      }

      await tx.testResult.upsert(
        buildTestResultPersistencePayload(
          attempt.id,
          attempt.assessmentTestId,
          attempt.studentProfileId,
          evaluation,
          submittedAt,
        ),
      );

      return {
        attemptId: attempt.id,
        testId: attempt.assessmentTestId,
        status: TestAttemptStatus.EVALUATED,
        submittedAt: submittedAt.toISOString(),
        showResultsImmediately: attempt.assessmentTest.showResultsImmediately,
        evaluation,
      };
    }, { timeout: 20_000, maxWait: 10_000 });
  }

  async getAttemptResult(profileId: string | null, attemptId: string) {
    assertStudentProfileId(profileId, 'Student profile required');

    const result = await this.prisma.testResult.findUnique({
      where: { attemptId },
      include: {
        assessmentTest: {
          select: {
            id: true,
            title: true,
            code: true,
            showResultsImmediately: true,
            totalMarks: true,
            passingMarks: true,
            hasNegativeMarking: true,
            correctMarks: true,
            negativeMarks: true,
          },
        },
        attempt: {
          include: {
            questions: {
              orderBy: { position: 'asc' },
              include: {
                question: {
                  include: {
                    options: { orderBy: { position: 'asc' } },
                    courseSubject: { include: { subject: true } },
                  },
                },
              },
            },
            answers: true,
          },
        },
      },
    });

    if (!result) {
      throw new NotFoundException('Result not found or not yet evaluated');
    }
    if (result.studentProfileId !== profileId) {
      throw new ForbiddenException('Access denied');
    }

    return formatAttemptResultResponse(result);
  }
}
