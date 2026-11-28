import { BadRequestException } from '@nestjs/common';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertRecord(
  value: unknown,
  label = 'Request body',
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException(`${label} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

export function assertUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw new BadRequestException(`${field} must be a valid UUID`);
  }
  return value.trim();
}

export function optionalUuid(
  value: unknown,
  field: string,
): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return assertUuid(value, field);
}

export function assertString(
  value: unknown,
  field: string,
  maxLength = 500,
): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException(`${field} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new BadRequestException(
      `${field} must be ${maxLength} characters or fewer`,
    );
  }
  return trimmed;
}

export function optionalString(
  value: unknown,
  field: string,
  maxLength = 5000,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLength) {
    throw new BadRequestException(
      `${field} must be ${maxLength} characters or fewer`,
    );
  }
  return trimmed;
}

export function optionalNullableString(
  value: unknown,
  field: string,
  maxLength = 5000,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return optionalString(value, field, maxLength);
}

export function assertInt(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new BadRequestException(`${field} must be an integer`);
  }
  if (value < min || value > max) {
    throw new BadRequestException(
      `${field} must be between ${min} and ${max}`,
    );
  }
  return value;
}

export function optionalInt(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined || value === null) return undefined;
  return assertInt(value, field, min, max);
}

export function optionalBoolean(
  value: unknown,
  field: string,
): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new BadRequestException(`${field} must be a boolean`);
  }
  return value;
}

export function assertEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new BadRequestException(
      `${field} must be one of: ${allowed.join(', ')}`,
    );
  }
  return value as T;
}

export function optionalEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): T | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return assertEnum(value, allowed, field);
}

export function optionalIsoDateOrNull(
  value: unknown,
  field: string,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new BadRequestException(`${field} must be a valid ISO date string`);
  }
  return value;
}

export function parsePaginationQuery(
  rawPage?: string,
  rawLimit?: string,
  defaultLimit = 20,
  maxLimit = 100,
): { page: number; limit: number } {
  let page = 1;
  if (rawPage !== undefined && rawPage !== '') {
    const parsed = Number(rawPage);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new BadRequestException('page must be a positive integer');
    }
    page = parsed;
  }

  let limit = defaultLimit;
  if (rawLimit !== undefined && rawLimit !== '') {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maxLimit) {
      throw new BadRequestException(
        `limit must be an integer between 1 and ${maxLimit}`,
      );
    }
    limit = parsed;
  }

  return { page, limit };
}
