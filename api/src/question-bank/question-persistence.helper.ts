import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  checkDatabaseQuestionDuplicates,
  resolveOrCreateChapterId,
} from './question-duplicate-check.helper.js';
import {
  QuestionDuplicateDetectionService,
  type QuestionFingerprints,
} from './question-duplicate-detection.service.js';
import {
  normalizeStoredQuestionMediaRef,
} from './question-media-path.util.js';
import {
  DIFFICULTIES,
  enumValue,
  httpUrl,
  int,
  isTransactionConflict,
  isUniqueConstraintError,
  LANGUAGES,
  NEET_SUBJECTS,
  obj,
  str,
  TYPES,
} from './question-validation.helper.js';

export type QuestionSavePolicy = {
  skipExisting?: boolean;
  duplicateMode?: 'SKIP_DUPLICATES' | 'UPDATE_EXISTING';
  matchExistingContent?: boolean;
  createMissingChapter?: boolean;
  skipReturnDetails?: boolean;
  courseSubjectCache?: Map<string, any>;
  duplicateService?: QuestionDuplicateDetectionService;
  precomputedFingerprints?: QuestionFingerprints;
  precheckedDbFingerprints?: boolean;
  requireVerifiedImages?: boolean;
};

export type PersistQuestionResult =
  | {
      isSkipped: true;
      status: 'skipped' | 'failed';
      duplicateCategory?: 'within_excel' | 'database';
      duplicateType?: 'exact' | 'equivalent' | 'answer_conflict' | 'id_conflict';
      matchedQuestionId?: string;
      matchedExternalId?: string;
      reason: string;
      id?: string;
      externalId?: string;
      importMeta?: { createdChapter?: string | null };
    }
  | {
      isSkipped?: false;
      id: string;
      externalId: string;
      importMeta?: { createdChapter?: string | null };
      [key: string]: any;
    };

export async function persistQuestionRecord(
  prisma: PrismaService,
  profileId: string | null,
  body: unknown,
  savePolicy: QuestionSavePolicy = {},
): Promise<any> {
  if (!profileId) {
    throw new BadRequestException('Administrator profile is not linked');
  }
  const input = obj(body);
  const targetId = str(input.id, 'id', false, 64);
  const courseCode = str(input.courseCode, 'courseCode', false, 50) || 'NEET';
  const subjectCode = str(input.subjectCode, 'subjectCode', true, 50)!;
  if (!NEET_SUBJECTS.includes(subjectCode.toUpperCase())) {
    throw new BadRequestException(
      'subjectCode must be PHYSICS, CHEMISTRY or BIOLOGY',
    );
  }
  const rawExternalId = str(input.externalId, 'externalId', false, 64);
  const externalId =
    rawExternalId ||
    `${courseCode.toUpperCase()}-${subjectCode.substring(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`.substring(
      0,
      64,
    );
  const type = enumValue(input.type, TYPES, 'SINGLE_CORRECT');
  const language = enumValue(input.language, LANGUAGES, 'BILINGUAL');
  const difficulty = enumValue(input.difficulty, DIFFICULTIES, 'MEDIUM');
  const textEn = str(input.textEn, 'textEn');
  const textTa = str(input.textTa, 'textTa');
  const questionImageUrl = normalizeStoredQuestionMediaRef(
    httpUrl(input.questionImageUrl, 'questionImageUrl'),
  );
  if (!textEn && !textTa && !questionImageUrl) {
    throw new BadRequestException('Question text or image is required');
  }
  const solutionEn = str(input.solutionEn, 'solutionEn');
  const solutionTa = str(input.solutionTa, 'solutionTa');
  const solutionImageUrl = normalizeStoredQuestionMediaRef(
    httpUrl(input.solutionImageUrl, 'solutionImageUrl'),
  );
  if (!solutionEn && !solutionTa && !solutionImageUrl) {
    throw new BadRequestException('Solution text or image is required');
  }

  const cacheKey = `${courseCode.toLowerCase()}:${subjectCode.toLowerCase()}`;
  let courseSubject = savePolicy.courseSubjectCache?.get(cacheKey);
  if (!courseSubject) {
    courseSubject = await prisma.courseSubject.findFirst({
      where: {
        course: { code: { equals: courseCode, mode: 'insensitive' } },
        subject: { code: { equals: subjectCode, mode: 'insensitive' } },
      },
      include: { chapters: true },
    });
    if (courseSubject && savePolicy.courseSubjectCache) {
      savePolicy.courseSubjectCache.set(cacheKey, courseSubject);
    }
  }
  if (!courseSubject) {
    throw new BadRequestException(
      `Course/subject not found: ${courseCode}/${subjectCode}`,
    );
  }

  const chapterTitle = str(input.chapterTitle, 'chapterTitle', false, 200);
  const chapter = chapterTitle
    ? (courseSubject.chapters as Array<{ id: string; title: string }>).find(
        (item) => item.title.toLowerCase() === chapterTitle.toLowerCase(),
      )
    : undefined;
  if (chapterTitle && !chapter && !savePolicy.createMissingChapter) {
    throw new BadRequestException(`Chapter not found: ${chapterTitle}`);
  }

  const options = (Array.isArray(input.options) ? input.options : []).map(
    (value, index) => {
      const option = obj(value);
      const rawLabel = str(option.label, `options[${index}].label`, false, 8);
      const legacy = ['A', 'B', 'C', 'D', 'E', 'F'];
      const legacyIdx = rawLabel ? legacy.indexOf(rawLabel.toUpperCase()) : -1;
      const label =
        legacyIdx !== -1
          ? String(legacyIdx + 1)
          : rawLabel || String(index + 1);
      const optionTextEn = str(option.textEn, `${label} textEn`);
      const optionTextTa = str(option.textTa, `${label} textTa`);
      const imageUrl = normalizeStoredQuestionMediaRef(
        httpUrl(option.imageUrl, `${label} imageUrl`),
      );
      if (!optionTextEn && !optionTextTa && !imageUrl) {
        throw new BadRequestException(
          `Option ${label} needs text or an image`,
        );
      }
      return {
        label,
        textEn: optionTextEn,
        textTa: optionTextTa,
        imageUrl,
        isCorrect: option.isCorrect === true,
        position: index + 1,
      };
    },
  );

  const numericalAnswer = str(
    input.numericalAnswer,
    'numericalAnswer',
    false,
    100,
  );
  if (type === 'NUMERICAL' && !numericalAnswer) {
    throw new BadRequestException('numericalAnswer is required');
  }
  if (type !== 'NUMERICAL') {
    if (options.length < 2 || options.length > 6) {
      throw new BadRequestException('MCQ questions require 2 to 6 options');
    }
    const correct = options.filter((option) => option.isCorrect).length;
    if (type === 'SINGLE_CORRECT' && correct !== 1) {
      throw new BadRequestException(
        'Single-correct question requires exactly one correct option',
      );
    }
    if (type === 'MULTIPLE_CORRECT' && correct < 1) {
      throw new BadRequestException(
        'Multiple-correct question requires at least one correct option',
      );
    }
  }

  const dupService =
    savePolicy.duplicateService ?? new QuestionDuplicateDetectionService();
  const rawQHash = str(input.questionImageHash, 'questionImageHash');
  const questionImageHash = await dupService.resolveImageHash(
    questionImageUrl,
    rawQHash,
  );
  const optionImageHashes = await Promise.all(
    options.map(async (opt, idx) => {
      const rawProvided = Array.isArray(input.options)
        ? (input.options[idx] as Record<string, unknown>)?.imageHash
        : undefined;
      return dupService.resolveImageHash(
        opt.imageUrl,
        typeof rawProvided === 'string' ? rawProvided : null,
      );
    }),
  );

  const fingerprints =
    savePolicy.precomputedFingerprints ||
    dupService.calculateFingerprints(
      {
        type,
        textEn,
        textTa,
        questionImageUrl,
        questionImageHash,
        options: options.map((opt, idx) => ({
          ...opt,
          imageHash: optionImageHashes[idx],
        })),
        numericalAnswer,
      },
      { questionImageHash, optionImageHashes },
    );

  const isExplicitUpdate =
    Boolean(targetId) || savePolicy.duplicateMode === 'UPDATE_EXISTING';

  const data = {
    courseSubjectId: courseSubject.id,
    type,
    language,
    difficulty,
    textEn,
    textTa,
    questionImageUrl,
    solutionEn,
    solutionTa,
    solutionImageUrl,
    numericalAnswer: type === 'NUMERICAL' ? numericalAnswer : null,
    contentFingerprint: fingerprints.contentFingerprint,
    equivalentFingerprint: fingerprints.equivalentFingerprint,
    fingerprintVersion: fingerprints.fingerprintVersion,
    correctMarks: int(
      input.correctMarks !== undefined &&
        input.correctMarks !== null &&
        input.correctMarks !== ''
        ? Math.abs(Number(input.correctMarks))
        : 4,
      4,
      0,
      20,
      'correctMarks',
    ),
    negativeMarks: int(
      input.negativeMarks !== undefined &&
        input.negativeMarks !== null &&
        input.negativeMarks !== ''
        ? Math.abs(Number(input.negativeMarks))
        : 1,
      1,
      0,
      20,
      'negativeMarks',
    ),
    source: str(input.source, 'source', false, 200),
    isActive: input.isActive !== false,
  };

  const persist = () =>
    prisma.$transaction(async (tx) => {
      try {
        if (typeof tx.$executeRawUnsafe === 'function') {
          await tx.$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock(hashtext($1))`,
            `q:${fingerprints.contentFingerprint}`,
          );
        }
      } catch {
        // Advisory lock might not be available in mock or test runners
      }

      let existing: any = null;
      if (targetId) {
        existing = await tx.question.findUnique({ where: { id: targetId } });
      } else if (!isExplicitUpdate) {
        const duplicateResult = await checkDatabaseQuestionDuplicates(tx, {
          courseSubjectId: courseSubject.id,
          type,
          textEn,
          textTa,
          questionImageUrl,
          questionImageHash,
          externalId,
          options,
          optionImageHashes,
          fingerprints,
          skipFingerprintsAndExternalId: Boolean(savePolicy.precheckedDbFingerprints),
        });
        if (duplicateResult) return duplicateResult;
      } else {
        existing = await tx.question.findFirst({
          where: {
            OR: [
              { externalId: { equals: externalId, mode: 'insensitive' as const } },
              ...(textEn
                ? [
                    {
                      courseSubjectId: courseSubject.id,
                      textEn: { equals: textEn, mode: 'insensitive' as const },
                    },
                  ]
                : []),
            ],
          },
        });
      }

      let isReferencedInAttempts = false;
      let hasLegacyUnsnapshottedRefs = false;
      let existingOptions: Array<{
        id: string;
        position: number;
        isCorrect: boolean;
      }> = [];

      if (existing) {
        const [
          attemptRefCount,
          demoRefCount,
          legacyAttemptRefCount,
          legacyDemoRefCount,
          dbOptions,
        ] = await Promise.all([
          typeof tx.attemptQuestion?.count === 'function'
            ? tx.attemptQuestion.count({ where: { questionId: existing.id } })
            : Promise.resolve(0),
          typeof tx.demoAttemptQuestion?.count === 'function'
            ? tx.demoAttemptQuestion.count({ where: { questionId: existing.id } })
            : Promise.resolve(0),
          typeof tx.attemptQuestion?.count === 'function'
            ? tx.attemptQuestion.count({
                where: {
                  questionId: existing.id,
                  questionSnapshot: { equals: Prisma.DbNull },
                },
              })
            : Promise.resolve(0),
          typeof tx.demoAttemptQuestion?.count === 'function'
            ? tx.demoAttemptQuestion.count({
                where: {
                  questionId: existing.id,
                  questionSnapshot: { equals: Prisma.DbNull },
                },
              })
            : Promise.resolve(0),
          typeof tx.questionOption?.findMany === 'function'
            ? tx.questionOption.findMany({
                where: { questionId: existing.id },
                orderBy: { position: 'asc' },
                select: { id: true, position: true, isCorrect: true },
              })
            : Promise.resolve([]),
        ]);
        isReferencedInAttempts = attemptRefCount > 0 || demoRefCount > 0;
        hasLegacyUnsnapshottedRefs =
          legacyAttemptRefCount > 0 || legacyDemoRefCount > 0;
        existingOptions = dbOptions;

        if (isReferencedInAttempts) {
          if (existing.type !== type) {
            throw new BadRequestException(
              'Cannot change question type for a question already used in examination attempts',
            );
          }
          if (type !== 'NUMERICAL' && existingOptions.length !== options.length) {
            throw new BadRequestException(
              'Cannot add or remove options for a question already used in examination attempts',
            );
          }
        }

        if (hasLegacyUnsnapshottedRefs) {
          if (
            type === 'NUMERICAL' &&
            (existing.numericalAnswer ?? null) !== (numericalAnswer ?? null)
          ) {
            throw new BadRequestException(
              'Cannot change numerical answer for a question referenced by legacy un-snapshotted attempts; use Answer Key Audit instead',
            );
          }
          if (type !== 'NUMERICAL') {
            const answerKeyChanged = existingOptions.some(
              (opt, idx) => opt.isCorrect !== options[idx]?.isCorrect,
            );
            if (answerKeyChanged) {
              throw new BadRequestException(
                'Cannot change the correct answer key for a question referenced by legacy un-snapshotted attempts; use Answer Key Audit instead',
              );
            }
          }
        }
      }

      const { chapterId, createdChapter } = await resolveOrCreateChapterId(
        tx,
        courseSubject,
        chapterTitle,
        chapter?.id ?? null,
        Boolean(savePolicy.courseSubjectCache),
      );

      const questionData = { ...data, chapterId };
      const question = existing
        ? await tx.question.update({
            where: { id: existing.id },
            data: questionData,
          })
        : await tx.question.create({
            data: {
              externalId,
              createdById: profileId,
              ...questionData,
            },
          });

      if (existing && isReferencedInAttempts) {
        if (type !== 'NUMERICAL') {
          for (let idx = 0; idx < existingOptions.length; idx++) {
            const existingOpt = existingOptions[idx];
            const nextOpt = options[idx];
            await tx.questionOption.update({
              where: { id: existingOpt.id },
              data: {
                label: nextOpt.label,
                textEn: nextOpt.textEn,
                textTa: nextOpt.textTa,
                imageUrl: nextOpt.imageUrl,
                ...(hasLegacyUnsnapshottedRefs
                  ? {}
                  : { isCorrect: nextOpt.isCorrect }),
              },
            });
          }
        }
      } else {
        if (existing) {
          await tx.questionOption.deleteMany({
            where: { questionId: question.id },
          });
        }
        if (type !== 'NUMERICAL' && options.length > 0) {
          await tx.questionOption.createMany({
            data: options.map((option) => ({
              questionId: question.id,
              ...option,
            })),
          });
        }
      }

      if (savePolicy.skipReturnDetails) {
        return {
          id: question.id,
          externalId: question.externalId,
          importMeta: { createdChapter },
        } as never;
      }

      const saved = await tx.question.findUnique({
        where: { id: question.id },
        include: { options: { orderBy: { position: 'asc' } } },
      });
      if (!saved) throw new Error('Question could not be read after save');
      return {
        ...saved,
        importMeta: { createdChapter },
      };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await persist();
    } catch (error) {
      const chapterRace =
        Boolean(chapterTitle) &&
        savePolicy.createMissingChapter &&
        isUniqueConstraintError(error);
      if (attempt < 2 && (isTransactionConflict(error) || chapterRace)) {
        continue;
      }
      throw error;
    }
  }
  throw new Error('Question save could not be completed');
}
