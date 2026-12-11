import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { validateEnv } from './common/config/env.validation.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { resolveSnapshotOrLegacy } from './common/utils/question-snapshot.util.js';
import { parsePaginationQuery } from './common/utils/request-validation.util.js';
import {
  parseOtpRequestDto,
  parseOtpVerifyDto,
  parseSaveDemoAnswerDto,
} from './demo-test/dto/demo-test.validators.js';
import {
  parseCreateOfflineSessionDto,
  parseEnterOfflineAnswersDto,
} from './offline-examination/dto/offline-examination.validators.js';
import {
  parseCreateAssessmentTestDto,
  parseCreateCategoryDto,
  parseSetTestQuestionsDto,
} from './test-series/dto/test-series.validators.js';

describe('Phase 2 Architecture, Validation, Error Filter & Env Consistency', () => {
  it('validates TestSeries, OfflineExam, DemoTest, and pagination inputs at runtime', () => {
    expect(() => parseCreateCategoryDto({ name: '' })).toThrow(BadRequestException);
    expect(() =>
      parseCreateAssessmentTestDto({ testSeriesId: 'bad-uuid', code: 'C', title: 'T' }),
    ).toThrow(BadRequestException);
    expect(() =>
      parseSetTestQuestionsDto({ questions: [{ questionId: 'not-uuid' }] }),
    ).toThrow(BadRequestException);
    expect(() =>
      parseCreateOfflineSessionDto({ assessmentTestId: 'bad', sessionName: 'S' }),
    ).toThrow(BadRequestException);
    expect(() =>
      parseEnterOfflineAnswersDto({
        studentProfileId: '11111111-1111-4111-8111-111111111111',
        rawAnswers: { '1': 123 as any },
      }),
    ).toThrow(BadRequestException);
    expect(() => parseOtpRequestDto({ phone: '' })).toThrow(BadRequestException);
    expect(() =>
      parseOtpVerifyDto({ challengeId: 'bad-uuid', otp: '123456' }),
    ).toThrow(BadRequestException);
    expect(() =>
      parseSaveDemoAnswerDto({
        questionId: '11111111-1111-4111-8111-111111111111',
        selectedOptionId: 'bad-opt',
      }),
    ).toThrow(BadRequestException);
    expect(() => parsePaginationQuery('0', '20')).toThrow(BadRequestException);
    expect(() => parsePaginationQuery('1', '500', 20, 100)).toThrow(
      BadRequestException,
    );
  });

  it('fails closed on corrupted snapshotted questions instead of falling back to master data', () => {
    expect(() => resolveSnapshotOrLegacy(null, 1)).toThrow(
      InternalServerErrorException,
    );
    expect(() => resolveSnapshotOrLegacy({ invalid: true }, 1)).toThrow(
      InternalServerErrorException,
    );
    expect(resolveSnapshotOrLegacy(null, 0)).toBeNull();
  });

  it('translates Prisma P2023 invalid UUID errors to 400 and attaches x-request-id', () => {
    const filter = new AllExceptionsFilter();
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const setHeader = vi.fn();

    filter.catch(
      { code: 'P2023', message: 'Invalid input syntax for type uuid' },
      {
        switchToHttp: () => ({
          getResponse: () => ({ status, setHeader }),
          getRequest: () => ({ method: 'GET', url: '/api/test', headers: {} }),
        }),
      } as any,
    );

    expect(setHeader).toHaveBeenCalledWith('x-request-id', expect.any(String));
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      message: 'Invalid identifier format.',
    });
  });

  it('validates required production environment variables without leaking secrets', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@host:5432/db',
        SUPABASE_URL: 'https://proj.supabase.co',
      }),
    ).toThrow(/DEMO_OTP_SECRET/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@host:5432/db',
        SUPABASE_URL: 'https://proj.supabase.co',
        DEMO_OTP_SECRET: 'strong-production-secret-key',
      }),
    ).toThrow(/INTERNAL_AUTH_AUDIT_SECRET/);

    expect(
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@host:5432/db',
        SUPABASE_URL: 'https://proj.supabase.co',
        DEMO_OTP_SECRET: 'strong-production-secret-key',
        INTERNAL_AUTH_AUDIT_SECRET: 'strong-internal-auth-audit-secret-32chars',
      }),
    ).toBeDefined();
  });
});
