import { timingSafeEqual } from 'node:crypto';

export function resolveInternalAuthAuditSecret(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const explicit = env.INTERNAL_AUTH_AUDIT_SECRET?.trim();
  if (explicit && explicit.length >= 16) {
    return explicit;
  }
  return null;
}

export function isValidInternalAuthAuditSecret(
  providedHeader: string | string[] | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const expected = resolveInternalAuthAuditSecret(env);
  if (!expected) return false;

  const provided = Array.isArray(providedHeader)
    ? providedHeader[0]?.trim()
    : providedHeader?.trim();
  if (!provided) return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}
