import type { Request } from 'express';

const SENSITIVE_KEY_PATTERN =
  /(password|passcode|otp|token|secret|cookie|authorization|api[_-]?key|connection[_-]?string|database[_-]?url|service[_-]?role|jwt|correct[_-]?option|correct[_-]?answer|answer[_-]?key|explanation|raw[_-]?body)/i;

const MAX_DEPTH = 3;
const MAX_KEYS = 20;
const MAX_ARRAY_ITEMS = 20;
const MAX_STRING_LEN = 400;
const MAX_SERIALIZED_BYTES = 4096;

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean' ? value : null;
  }
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LEN ? `${value.slice(0, MAX_STRING_LEN)}...` : value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (depth >= MAX_DEPTH) {
    return '[TRUNCATED]';
  }
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(value as Record<string, unknown>).slice(0, MAX_KEYS);
    for (const [key, val] of entries) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeValue(val, depth + 1);
      }
    }
    return out;
  }
  if (typeof value === 'bigint' || typeof value === 'symbol') {
    return value.toString().slice(0, MAX_STRING_LEN);
  }
  return '[UNSERIALIZABLE]';
}

export function sanitizeAuditRecordPayload(
  payload: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const sanitized = sanitizeValue(payload, 0) as Record<string, unknown>;
  const keys = Object.keys(sanitized);
  if (keys.length === 0) return null;

  try {
    const serialized = JSON.stringify(sanitized);
    if (serialized.length <= MAX_SERIALIZED_BYTES) {
      return sanitized;
    }
    return {
      _truncated: true,
      summary: serialized.slice(0, MAX_SERIALIZED_BYTES - 64),
    };
  } catch {
    return null;
  }
}

export function diffChangedFields(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  fields?: readonly string[],
): {
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
} {
  if (!before || !after) {
    return { previousValues: null, newValues: null };
  }
  const keys = fields ?? Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  const prev: Record<string, unknown> = {};
  const next: Record<string, unknown> = {};

  for (const key of keys) {
    if (SENSITIVE_KEY_PATTERN.test(key)) continue;
    const oldVal = before[key];
    const newVal = after[key];
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      prev[key] = oldVal ?? null;
      next[key] = newVal ?? null;
    }
  }

  return {
    previousValues: sanitizeAuditRecordPayload(prev),
    newValues: sanitizeAuditRecordPayload(next),
  };
}

const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6_REGEX = /^[0-9a-fA-F:]+$/;

export function normalizeIpAddress(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  if (candidate.startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  if (IPV4_REGEX.test(candidate) || (candidate.includes(':') && IPV6_REGEX.test(candidate))) {
    return candidate.slice(0, 64);
  }
  return null;
}

export function resolveClientIp(request?: Partial<Request> | null): string | null {
  if (!request) return null;
  // Use Express-resolved request.ip (respects configured trust proxy) or socket remoteAddress;
  // never blindly parse arbitrary X-Forwarded-For chains.
  const raw =
    (typeof request.ip === 'string' && request.ip) ||
    request.socket?.remoteAddress ||
    null;
  return normalizeIpAddress(raw);
}

export function resolveRequestId(request?: Partial<Request> | null): string | null {
  if (!request?.headers) return null;
  const header = request.headers['x-request-id'] ?? request.headers['x-correlation-id'];
  const val = Array.isArray(header) ? header[0] : header;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || !/^[A-Za-z0-9._-]{4,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function escapeCsvCell(value: unknown): string {
  let str = '';
  if (value === null || value === undefined) {
    str = '';
  } else if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    str = `${value}`;
  } else if (value instanceof Date) {
    str = value.toISOString();
  } else {
    str = JSON.stringify(value) ?? '';
  }
  // Protect against CSV formula injection in Excel / Google Sheets / LibreOffice
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
