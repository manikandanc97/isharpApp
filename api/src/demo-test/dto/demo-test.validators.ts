import { BadRequestException } from '@nestjs/common';
import {
  assertRecord,
  assertString,
  assertUuid,
  optionalBoolean,
  optionalInt,
  optionalNullableString,
  optionalString,
  optionalUuid,
} from '../../common/utils/request-validation.util.js';
import type {
  SaveDemoAnswerInput,
  StartDemoAttemptInput,
} from '../demo-test.service.js';

export function parseOtpRequestDto(body: unknown): {
  phone: string;
  marketingConsent?: boolean;
} {
  const input = assertRecord(body);
  return {
    phone: assertString(input.phone, 'phone', 32),
    marketingConsent: optionalBoolean(
      input.marketingConsent,
      'marketingConsent',
    ),
  };
}

export function parseOtpResendDto(body: unknown): { challengeId: string } {
  const input = assertRecord(body);
  return {
    challengeId: assertUuid(input.challengeId, 'challengeId'),
  };
}

export function parseOtpVerifyDto(body: unknown): {
  challengeId: string;
  otp: string;
  marketingConsent?: boolean;
} {
  const input = assertRecord(body);
  return {
    challengeId: assertUuid(input.challengeId, 'challengeId'),
    otp: assertString(input.otp, 'otp', 12),
    marketingConsent: optionalBoolean(
      input.marketingConsent,
      'marketingConsent',
    ),
  };
}

export function parseStartDemoAttemptDto(body: unknown): StartDemoAttemptInput {
  if (body === undefined || body === null) return {};
  const input = assertRecord(body);
  return {
    subject: optionalString(input.subject, 'subject', 32) as
      | StartDemoAttemptInput['subject']
      | undefined,
    language: optionalString(input.language, 'language', 8) as
      | StartDemoAttemptInput['language']
      | undefined,
    questionCount: optionalInt(input.questionCount, 'questionCount', 1, 180),
    idempotencyKey: optionalString(input.idempotencyKey, 'idempotencyKey', 64),
    isPreview: false,
  };
}

export function parseSaveDemoAnswerDto(body: unknown): SaveDemoAnswerInput {
  const input = assertRecord(body);
  const selectedOptionId =
    input.selectedOptionId === undefined
      ? undefined
      : input.selectedOptionId === null || input.selectedOptionId === ''
        ? null
        : assertUuid(input.selectedOptionId, 'selectedOptionId');

  return {
    questionId: assertUuid(input.questionId, 'questionId'),
    selectedOptionId,
    numericalAnswer: optionalNullableString(
      input.numericalAnswer,
      'numericalAnswer',
      100,
    ),
    isMarkedForReview: optionalBoolean(
      input.isMarkedForReview,
      'isMarkedForReview',
    ),
    isVisited: optionalBoolean(input.isVisited, 'isVisited'),
    timeSpentSeconds: optionalInt(
      input.timeSpentSeconds,
      'timeSpentSeconds',
      0,
      86400,
    ),
  };
}

export function parseSubmitDemoAttemptDto(body: unknown): {
  answers?: Record<string, SaveDemoAnswerInput>;
} {
  if (body === undefined || body === null) return {};
  const input = assertRecord(body);
  if (input.answers === undefined) return {};
  const rawAnswers = assertRecord(input.answers, 'answers');
  const answers: Record<string, SaveDemoAnswerInput> = {};
  for (const [qId, val] of Object.entries(rawAnswers)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) {
      throw new BadRequestException(`answers.${qId} must be an object`);
    }
    answers[qId] = parseSaveDemoAnswerDto({ ...(val as object), questionId: qId });
  }
  return { answers };
}

export function parseTrackCtaDto(body: unknown): {
  ctaName: string;
  attemptId?: string;
} {
  if (body === undefined || body === null) return { ctaName: 'unknown' };
  const input = assertRecord(body);
  return {
    ctaName: optionalString(input.ctaName, 'ctaName', 64) || 'unknown',
    attemptId: optionalUuid(input.attemptId, 'attemptId'),
  };
}
