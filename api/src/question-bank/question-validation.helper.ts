import { BadRequestException } from '@nestjs/common';
import { isCanonicalQuestionMediaPath } from './question-media-path.util.js';

export type Data = Record<string, unknown>;

export const TYPES = ['SINGLE_CORRECT', 'MULTIPLE_CORRECT', 'NUMERICAL'] as const;
export const LANGUAGES = ['ENGLISH', 'TAMIL', 'BILINGUAL'] as const;
export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export const NEET_SUBJECTS = ['PHYSICS', 'CHEMISTRY', 'BIOLOGY'];

export function obj(value: unknown): Data {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Invalid request body');
  return value as Data;
}

export function str(
  value: unknown,
  name: string,
  required = false,
  max = 20_000,
) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (required && !result) throw new BadRequestException(`${name} is required`);
  if (result.length > max) throw new BadRequestException(`${name} is too long`);
  return result || null;
}

export function enumValue<T extends readonly string[]>(
  value: unknown,
  values: T,
  fallback: T[number],
): T[number] {
  const result =
    typeof value === 'string' ? value.trim().toUpperCase() : fallback;
  if (!values.includes(result as T[number]))
    throw new BadRequestException(`Invalid value: ${result}`);
  return result as T[number];
}

export function int(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  name = 'Number',
) {
  const result =
    value === undefined || value === null || value === ''
      ? fallback
      : Number(value);
  if (!Number.isInteger(result) || result < min || result > max)
    throw new BadRequestException(`${name} must be between ${min} and ${max}`);
  return result;
}

export function httpUrl(value: unknown, name: string) {
  const result = str(value, name, false, 200_000);
  if (!result) return null;
  if (isCanonicalQuestionMediaPath(result)) return result;
  if (result.startsWith('/')) {
    if (
      result.startsWith('//') ||
      (!result.startsWith('/uploads/question-media/') &&
        !result.startsWith('/api/media/question-media'))
    ) {
      throw new BadRequestException(`${name} must reference a valid question media path`);
    }
    return result;
  }
  if (result.startsWith('data:image/')) {
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(result)) {
      throw new BadRequestException(`${name} only supports JPG, PNG, or WebP data URIs`);
    }
    return result;
  }
  try {
    if (!['http:', 'https:'].includes(new URL(result).protocol))
      throw new Error();
  } catch {
    throw new BadRequestException(`${name} must be an HTTP(S) or valid image URL`);
  }
  return result;
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return 'code' in error && error.code === 'P2002';
}

export function isForeignKeyConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return 'code' in error && error.code === 'P2003';
}

export function isTransactionConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  return error.code === 'P2034';
}

