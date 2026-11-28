import { BadRequestException } from '@nestjs/common';

export interface StartAttemptDto {
  testId: string;
}

export interface AutosaveAnswerDto {
  questionId: string;
  selectedOptionId?: string | null;
  numericalAnswer?: string | null;
  isMarkedForReview?: boolean;
  isVisited?: boolean;
  timeSpentSeconds?: number;
}

export interface SubmitAttemptDto {
  timeSpentSeconds?: number;
}

export interface AnswerKeyAuditDto {
  questionId: string;
  newKey: string;
  changeType: 'ANSWER_CHANGE' | 'QUESTION_DROPPED' | 'MULTIPLE_CORRECT';
  reason: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(`${label} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

function assertUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw new BadRequestException(`${field} must be a valid UUID`);
  }
  return value.trim();
}

export function parseAutosaveAnswerDto(body: unknown): AutosaveAnswerDto {
  const input = assertRecord(body, 'Request body');
  const questionId = assertUuid(input.questionId, 'questionId');

  let selectedOptionId: string | null | undefined;
  if (input.selectedOptionId !== undefined) {
    selectedOptionId =
      input.selectedOptionId === null || input.selectedOptionId === ''
        ? null
        : assertUuid(input.selectedOptionId, 'selectedOptionId');
  }

  let numericalAnswer: string | null | undefined;
  if (input.numericalAnswer !== undefined) {
    if (input.numericalAnswer === null) {
      numericalAnswer = null;
    } else if (typeof input.numericalAnswer === 'string') {
      const trimmed = input.numericalAnswer.trim();
      if (trimmed.length > 100) {
        throw new BadRequestException('numericalAnswer must be 100 characters or fewer');
      }
      numericalAnswer = trimmed || null;
    } else {
      throw new BadRequestException('numericalAnswer must be a string or null');
    }
  }

  if (
    input.isMarkedForReview !== undefined &&
    typeof input.isMarkedForReview !== 'boolean'
  ) {
    throw new BadRequestException('isMarkedForReview must be a boolean');
  }
  if (input.isVisited !== undefined && typeof input.isVisited !== 'boolean') {
    throw new BadRequestException('isVisited must be a boolean');
  }

  let timeSpentSeconds: number | undefined;
  if (input.timeSpentSeconds !== undefined) {
    if (
      typeof input.timeSpentSeconds !== 'number' ||
      !Number.isFinite(input.timeSpentSeconds) ||
      input.timeSpentSeconds < 0
    ) {
      throw new BadRequestException(
        'timeSpentSeconds must be a non-negative finite number',
      );
    }
    timeSpentSeconds = Math.floor(input.timeSpentSeconds);
  }

  return {
    questionId,
    selectedOptionId,
    numericalAnswer,
    isMarkedForReview: input.isMarkedForReview as boolean | undefined,
    isVisited: input.isVisited as boolean | undefined,
    timeSpentSeconds,
  };
}

export function parseSubmitAttemptDto(body: unknown): SubmitAttemptDto | undefined {
  if (body === undefined || body === null) return undefined;
  const input = assertRecord(body, 'Request body');
  if (input.timeSpentSeconds === undefined) return {};
  if (
    typeof input.timeSpentSeconds !== 'number' ||
    !Number.isFinite(input.timeSpentSeconds) ||
    input.timeSpentSeconds < 0
  ) {
    throw new BadRequestException(
      'timeSpentSeconds must be a non-negative finite number',
    );
  }
  return { timeSpentSeconds: Math.floor(input.timeSpentSeconds) };
}

export function parseAnswerKeyAuditDto(body: unknown): AnswerKeyAuditDto {
  const input = assertRecord(body, 'Request body');
  const questionId = assertUuid(input.questionId, 'questionId');
  const changeType = input.changeType;
  if (
    changeType !== 'ANSWER_CHANGE' &&
    changeType !== 'QUESTION_DROPPED' &&
    changeType !== 'MULTIPLE_CORRECT'
  ) {
    throw new BadRequestException('Invalid answer key changeType');
  }
  if (typeof input.newKey !== 'string' || !input.newKey.trim()) {
    throw new BadRequestException('newKey is required');
  }
  if (typeof input.reason !== 'string' || !input.reason.trim()) {
    throw new BadRequestException('reason is required');
  }
  return {
    questionId,
    newKey: input.newKey.trim().slice(0, 200),
    changeType,
    reason: input.reason.trim().slice(0, 500),
  };
}
