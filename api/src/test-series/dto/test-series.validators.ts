import { BadRequestException } from '@nestjs/common';
import {
  assertEnum,
  assertInt,
  assertRecord,
  assertString,
  assertUuid,
  optionalBoolean,
  optionalEnum,
  optionalInt,
  optionalIsoDateOrNull,
  optionalString,
  optionalUuid,
} from '../../common/utils/request-validation.util.js';
import { AssessmentTestType } from '../../generated/prisma/client.js';
import type { SubjectAllocationInput } from '../question-selection.engine.js';
import type {
  CreateAssessmentTestDto,
  CreateCategoryDto,
  CreateStandaloneTestDto,
  CreateTestSeriesDto,
  DuplicateTestDto,
  GenerateQuestionsDto,
  SetTestBlueprintDto,
  SetTestQuestionsDto,
  UpdateAssessmentTestDto,
  UpdateCategoryDto,
  UpdateStandaloneTestDto,
  UpdateTestSeriesDto,
} from './test-series.dto.js';

const ASSESSMENT_TEST_TYPES = Object.values(AssessmentTestType);
const PATTERN_MODES = ['DEFAULT_NEET', 'MANUAL'] as const;
const SELECTION_MODES = ['AUTOMATIC', 'MANUAL'] as const;

function parseSubjectAllocations(raw: unknown): SubjectAllocationInput[] {
  if (!Array.isArray(raw)) {
    throw new BadRequestException('subjectAllocations must be an array');
  }
  return raw.map((item, idx) => {
    const obj = assertRecord(item, `subjectAllocations[${idx}]`);
    return {
      courseSubjectId: assertString(
        obj.courseSubjectId,
        `subjectAllocations[${idx}].courseSubjectId`,
        64,
      ),
      subjectCode: assertString(
        obj.subjectCode,
        `subjectAllocations[${idx}].subjectCode`,
        50,
      ),
      subjectName: assertString(
        obj.subjectName,
        `subjectAllocations[${idx}].subjectName`,
        100,
      ),
      chapterMode: assertEnum(
        obj.chapterMode ?? 'ALL',
        ['ALL', 'SELECTED'] as const,
        `subjectAllocations[${idx}].chapterMode`,
      ),
      chapterAllocationMode: assertEnum(
        obj.chapterAllocationMode ?? 'AUTOMATIC',
        ['AUTOMATIC', 'MANUAL'] as const,
        `subjectAllocations[${idx}].chapterAllocationMode`,
      ),
      questionCount: assertInt(
        obj.questionCount,
        `subjectAllocations[${idx}].questionCount`,
        0,
        300,
      ),
      chapterIds: Array.isArray(obj.chapterIds)
        ? obj.chapterIds.map((c, ci) =>
            assertUuid(c, `subjectAllocations[${idx}].chapterIds[${ci}]`),
          )
        : undefined,
      chapterAllocations: Array.isArray(obj.chapterAllocations)
        ? obj.chapterAllocations.map((ca, ci) => {
            const cObj = assertRecord(
              ca,
              `subjectAllocations[${idx}].chapterAllocations[${ci}]`,
            );
            return {
              chapterId: assertUuid(
                cObj.chapterId,
                `subjectAllocations[${idx}].chapterAllocations[${ci}].chapterId`,
              ),
              count: assertInt(
                cObj.count,
                `subjectAllocations[${idx}].chapterAllocations[${ci}].count`,
                0,
                300,
              ),
            };
          })
        : undefined,
    };
  });
}

export function parseCreateCategoryDto(body: unknown): CreateCategoryDto {
  const input = assertRecord(body);
  return {
    name: assertString(input.name, 'name', 150),
    slug: optionalString(input.slug, 'slug', 100),
    description: optionalString(input.description, 'description', 2000),
    position: optionalInt(input.position, 'position', 0, 1000),
    isActive: optionalBoolean(input.isActive, 'isActive'),
  };
}

export function parseUpdateCategoryDto(body: unknown): UpdateCategoryDto {
  const input = assertRecord(body);
  return {
    name: optionalString(input.name, 'name', 150),
    slug: optionalString(input.slug, 'slug', 100),
    description: optionalString(input.description, 'description', 2000),
    position: optionalInt(input.position, 'position', 0, 1000),
    isActive: optionalBoolean(input.isActive, 'isActive'),
  };
}

export function parseCreateTestSeriesDto(body: unknown): CreateTestSeriesDto {
  const input = assertRecord(body);
  return {
    title: assertString(input.title, 'title', 200),
    slug: optionalString(input.slug, 'slug', 200),
    description: optionalString(input.description, 'description', 5000),
    categoryId: assertUuid(input.categoryId, 'categoryId'),
    academicYear: optionalString(input.academicYear, 'academicYear', 32),
    coverImageUrl: optionalString(input.coverImageUrl, 'coverImageUrl', 2000),
    courseId: optionalUuid(input.courseId, 'courseId'),
    isActive: optionalBoolean(input.isActive, 'isActive'),
    startDate: optionalIsoDateOrNull(input.startDate, 'startDate'),
    endDate: optionalIsoDateOrNull(input.endDate, 'endDate'),
  };
}

export function parseUpdateTestSeriesDto(body: unknown): UpdateTestSeriesDto {
  const input = assertRecord(body);
  return {
    title: optionalString(input.title, 'title', 200),
    slug: optionalString(input.slug, 'slug', 200),
    description: optionalString(input.description, 'description', 5000),
    categoryId: optionalUuid(input.categoryId, 'categoryId'),
    academicYear: optionalString(input.academicYear, 'academicYear', 32),
    coverImageUrl: optionalString(input.coverImageUrl, 'coverImageUrl', 2000),
    courseId: optionalUuid(input.courseId, 'courseId'),
    isActive: optionalBoolean(input.isActive, 'isActive'),
    startDate: optionalIsoDateOrNull(input.startDate, 'startDate'),
    endDate: optionalIsoDateOrNull(input.endDate, 'endDate'),
  };
}

export function parseCreateStandaloneTestDto(
  body: unknown,
): CreateStandaloneTestDto {
  const input = assertRecord(body);
  return {
    categoryId: assertUuid(input.categoryId, 'categoryId'),
    title: assertString(input.title, 'title', 200),
    code: optionalString(input.code, 'code', 64),
    description: optionalString(input.description, 'description', 5000),
    isActive: optionalBoolean(input.isActive, 'isActive'),
    scheduledAt: optionalIsoDateOrNull(input.scheduledAt, 'scheduledAt'),
    availableUntil: optionalIsoDateOrNull(
      input.availableUntil,
      'availableUntil',
    ),
    examPatternMode: optionalEnum(
      input.examPatternMode,
      PATTERN_MODES,
      'examPatternMode',
    ),
    examPatternVersion: optionalString(
      input.examPatternVersion,
      'examPatternVersion',
      32,
    ),
    questionSelectionMode: optionalEnum(
      input.questionSelectionMode,
      SELECTION_MODES,
      'questionSelectionMode',
    ),
    durationMode: optionalEnum(
      input.durationMode,
      SELECTION_MODES,
      'durationMode',
    ),
    durationMinutes: optionalInt(
      input.durationMinutes,
      'durationMinutes',
      1,
      600,
    ),
    totalQuestions: optionalInt(input.totalQuestions, 'totalQuestions', 1, 500),
    correctMarks: optionalInt(input.correctMarks, 'correctMarks', 1, 20),
    negativeMarks: optionalInt(input.negativeMarks, 'negativeMarks', 0, 20),
    hasNegativeMarking: optionalBoolean(
      input.hasNegativeMarking,
      'hasNegativeMarking',
    ),
    passingMarks:
      input.passingMarks === null
        ? null
        : optionalInt(input.passingMarks, 'passingMarks', 0, 2000),
    maxAttempts: optionalInt(input.maxAttempts, 'maxAttempts', 1, 100),
    randomizeQuestions: optionalBoolean(
      input.randomizeQuestions,
      'randomizeQuestions',
    ),
    randomizeOptions: optionalBoolean(
      input.randomizeOptions,
      'randomizeOptions',
    ),
    showResultsImmediately: optionalBoolean(
      input.showResultsImmediately,
      'showResultsImmediately',
    ),
    subjectDistribution:
      input.subjectDistribution !== undefined
        ? parseSubjectAllocations(input.subjectDistribution)
        : undefined,
    questionIds: Array.isArray(input.questionIds)
      ? input.questionIds.map((id, i) => assertUuid(id, `questionIds[${i}]`))
      : undefined,
  };
}

export function parseUpdateStandaloneTestDto(
  body: unknown,
): UpdateStandaloneTestDto {
  const input = assertRecord(body);
  return {
    categoryId: optionalUuid(input.categoryId, 'categoryId'),
    title: optionalString(input.title, 'title', 200),
    description: optionalString(input.description, 'description', 5000),
    isActive: optionalBoolean(input.isActive, 'isActive'),
    scheduledAt: optionalIsoDateOrNull(input.scheduledAt, 'scheduledAt'),
    availableUntil: optionalIsoDateOrNull(
      input.availableUntil,
      'availableUntil',
    ),
    examPatternMode: optionalEnum(
      input.examPatternMode,
      PATTERN_MODES,
      'examPatternMode',
    ),
    examPatternVersion: optionalString(
      input.examPatternVersion,
      'examPatternVersion',
      32,
    ),
    questionSelectionMode: optionalEnum(
      input.questionSelectionMode,
      SELECTION_MODES,
      'questionSelectionMode',
    ),
    durationMode: optionalEnum(
      input.durationMode,
      SELECTION_MODES,
      'durationMode',
    ),
    durationMinutes: optionalInt(
      input.durationMinutes,
      'durationMinutes',
      1,
      600,
    ),
    totalQuestions: optionalInt(input.totalQuestions, 'totalQuestions', 1, 500),
    correctMarks: optionalInt(input.correctMarks, 'correctMarks', 1, 20),
    negativeMarks: optionalInt(input.negativeMarks, 'negativeMarks', 0, 20),
    hasNegativeMarking: optionalBoolean(
      input.hasNegativeMarking,
      'hasNegativeMarking',
    ),
    passingMarks:
      input.passingMarks === null
        ? null
        : optionalInt(input.passingMarks, 'passingMarks', 0, 2000),
    maxAttempts: optionalInt(input.maxAttempts, 'maxAttempts', 1, 100),
    randomizeQuestions: optionalBoolean(
      input.randomizeQuestions,
      'randomizeQuestions',
    ),
    randomizeOptions: optionalBoolean(
      input.randomizeOptions,
      'randomizeOptions',
    ),
    showResultsImmediately: optionalBoolean(
      input.showResultsImmediately,
      'showResultsImmediately',
    ),
    subjectDistribution:
      input.subjectDistribution !== undefined
        ? parseSubjectAllocations(input.subjectDistribution)
        : undefined,
    questionIds: Array.isArray(input.questionIds)
      ? input.questionIds.map((id, i) => assertUuid(id, `questionIds[${i}]`))
      : undefined,
  };
}

export function parseDuplicateTestDto(body: unknown): DuplicateTestDto {
  if (body === undefined || body === null) return {};
  const input = assertRecord(body);
  return {
    mode: optionalEnum(
      input.mode,
      ['COPY_QUESTIONS', 'REGENERATE_QUESTIONS'] as const,
      'mode',
    ),
  };
}

export function parseGenerateQuestionsDto(body: unknown): GenerateQuestionsDto {
  const input = assertRecord(body);
  return {
    subjectAllocations: parseSubjectAllocations(input.subjectAllocations),
    excludeQuestionIds: Array.isArray(input.excludeQuestionIds)
      ? input.excludeQuestionIds.map((id, i) =>
          assertUuid(id, `excludeQuestionIds[${i}]`),
        )
      : undefined,
  };
}

export function parseCreateAssessmentTestDto(
  body: unknown,
): CreateAssessmentTestDto {
  const input = assertRecord(body);
  return {
    testSeriesId: assertUuid(input.testSeriesId, 'testSeriesId'),
    code: assertString(input.code, 'code', 64),
    title: assertString(input.title, 'title', 200),
    description: optionalString(input.description, 'description', 5000),
    instructionsEn: optionalString(
      input.instructionsEn,
      'instructionsEn',
      10000,
    ),
    instructionsTa: optionalString(
      input.instructionsTa,
      'instructionsTa',
      10000,
    ),
    testType: optionalEnum(input.testType, ASSESSMENT_TEST_TYPES, 'testType'),
    isActive: optionalBoolean(input.isActive, 'isActive'),
    isCancelled: optionalBoolean(input.isCancelled, 'isCancelled'),
    durationMinutes: optionalInt(
      input.durationMinutes,
      'durationMinutes',
      1,
      600,
    ),
    totalQuestions: optionalInt(input.totalQuestions, 'totalQuestions', 1, 500),
    totalMarks: optionalInt(input.totalMarks, 'totalMarks', 1, 5000),
    passingMarks: optionalInt(input.passingMarks, 'passingMarks', 0, 5000),
    hasNegativeMarking: optionalBoolean(
      input.hasNegativeMarking,
      'hasNegativeMarking',
    ),
    correctMarks: optionalInt(input.correctMarks, 'correctMarks', 1, 20),
    negativeMarks: optionalInt(input.negativeMarks, 'negativeMarks', 0, 20),
    maxAttempts: optionalInt(input.maxAttempts, 'maxAttempts', 1, 100),
    randomizeQuestions: optionalBoolean(
      input.randomizeQuestions,
      'randomizeQuestions',
    ),
    randomizeOptions: optionalBoolean(
      input.randomizeOptions,
      'randomizeOptions',
    ),
    showResultsImmediately: optionalBoolean(
      input.showResultsImmediately,
      'showResultsImmediately',
    ),
    isOfflineAvailable: optionalBoolean(
      input.isOfflineAvailable,
      'isOfflineAvailable',
    ),
    orderIndex: optionalInt(input.orderIndex, 'orderIndex', 0, 1000),
    scheduledAt: optionalIsoDateOrNull(input.scheduledAt, 'scheduledAt'),
    availableUntil: optionalIsoDateOrNull(
      input.availableUntil,
      'availableUntil',
    ),
  };
}

export function parseUpdateAssessmentTestDto(
  body: unknown,
): UpdateAssessmentTestDto {
  const input = assertRecord(body);
  return {
    code: optionalString(input.code, 'code', 64),
    title: optionalString(input.title, 'title', 200),
    description: optionalString(input.description, 'description', 5000),
    instructionsEn: optionalString(
      input.instructionsEn,
      'instructionsEn',
      10000,
    ),
    instructionsTa: optionalString(
      input.instructionsTa,
      'instructionsTa',
      10000,
    ),
    testType: optionalEnum(input.testType, ASSESSMENT_TEST_TYPES, 'testType'),
    isActive: optionalBoolean(input.isActive, 'isActive'),
    isCancelled: optionalBoolean(input.isCancelled, 'isCancelled'),
    durationMinutes: optionalInt(
      input.durationMinutes,
      'durationMinutes',
      1,
      600,
    ),
    totalQuestions: optionalInt(input.totalQuestions, 'totalQuestions', 1, 500),
    totalMarks: optionalInt(input.totalMarks, 'totalMarks', 1, 5000),
    passingMarks: optionalInt(input.passingMarks, 'passingMarks', 0, 5000),
    hasNegativeMarking: optionalBoolean(
      input.hasNegativeMarking,
      'hasNegativeMarking',
    ),
    correctMarks: optionalInt(input.correctMarks, 'correctMarks', 1, 20),
    negativeMarks: optionalInt(input.negativeMarks, 'negativeMarks', 0, 20),
    maxAttempts: optionalInt(input.maxAttempts, 'maxAttempts', 1, 100),
    randomizeQuestions: optionalBoolean(
      input.randomizeQuestions,
      'randomizeQuestions',
    ),
    randomizeOptions: optionalBoolean(
      input.randomizeOptions,
      'randomizeOptions',
    ),
    showResultsImmediately: optionalBoolean(
      input.showResultsImmediately,
      'showResultsImmediately',
    ),
    isOfflineAvailable: optionalBoolean(
      input.isOfflineAvailable,
      'isOfflineAvailable',
    ),
    orderIndex: optionalInt(input.orderIndex, 'orderIndex', 0, 1000),
    scheduledAt: optionalIsoDateOrNull(input.scheduledAt, 'scheduledAt'),
    availableUntil: optionalIsoDateOrNull(
      input.availableUntil,
      'availableUntil',
    ),
  };
}

export function parseSetTestQuestionsDto(body: unknown): SetTestQuestionsDto {
  const input = assertRecord(body);
  if (!Array.isArray(input.questions)) {
    throw new BadRequestException('questions must be an array');
  }
  return {
    questions: input.questions.map((item, idx) => {
      const q = assertRecord(item, `questions[${idx}]`);
      return {
        questionId: assertUuid(q.questionId, `questions[${idx}].questionId`),
        section: optionalString(q.section, `questions[${idx}].section`, 50),
        position: optionalInt(q.position, `questions[${idx}].position`, 1, 500),
        correctMarks: optionalInt(
          q.correctMarks,
          `questions[${idx}].correctMarks`,
          1,
          20,
        ),
        negativeMarks: optionalInt(
          q.negativeMarks,
          `questions[${idx}].negativeMarks`,
          0,
          20,
        ),
      };
    }),
  };
}

export function parseSetTestBlueprintDto(body: unknown): SetTestBlueprintDto {
  const input = assertRecord(body);
  if (!Array.isArray(input.blueprints)) {
    throw new BadRequestException('blueprints must be an array');
  }
  return {
    blueprints: input.blueprints.map((item, idx) => {
      const bp = assertRecord(item, `blueprints[${idx}]`);
      return {
        subjectCode: assertString(
          bp.subjectCode,
          `blueprints[${idx}].subjectCode`,
          50,
        ),
        subjectName: assertString(
          bp.subjectName,
          `blueprints[${idx}].subjectName`,
          100,
        ),
        chapterId: optionalUuid(bp.chapterId, `blueprints[${idx}].chapterId`),
        sectionName: optionalString(
          bp.sectionName,
          `blueprints[${idx}].sectionName`,
          50,
        ),
        totalQuestions: assertInt(
          bp.totalQuestions,
          `blueprints[${idx}].totalQuestions`,
          1,
          500,
        ),
        mandatoryCount: assertInt(
          bp.mandatoryCount,
          `blueprints[${idx}].mandatoryCount`,
          0,
          500,
        ),
        correctMarks: optionalInt(
          bp.correctMarks,
          `blueprints[${idx}].correctMarks`,
          1,
          20,
        ),
        negativeMarks: optionalInt(
          bp.negativeMarks,
          `blueprints[${idx}].negativeMarks`,
          0,
          20,
        ),
        orderIndex: optionalInt(
          bp.orderIndex,
          `blueprints[${idx}].orderIndex`,
          0,
          500,
        ),
      };
    }),
  };
}
