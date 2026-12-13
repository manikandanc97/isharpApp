import type { NextRequest } from 'next/server';
import { getNestApiClient } from '@/lib/nest-api';

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

export interface DistributedRateLimitDecision {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
}

const buckets = new Map<string, RateLimitEntry>();
const MAX_BUCKETS = 5_000;
const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6_REGEX = /^[0-9a-fA-F:]+$/;

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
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

/**
 * Resolves the trusted client IP from proxy headers without trusting arbitrary
 * client-supplied forwarding chains.
 */
export function resolveTrustedClientIp(
  request: Pick<NextRequest | Request, 'headers'>,
): string {
  if (process.env.VERCEL === '1') {
    const vercelIp = normalizeIp(request.headers.get('x-vercel-forwarded-for')?.split(',')[0]);
    if (vercelIp) return vercelIp;
  }

  const realIp = normalizeIp(request.headers.get('x-real-ip'));
  if (realIp) return realIp;

  const forwardedParts = request.headers.get('x-forwarded-for')?.split(',') ?? [];
  const lastHop = forwardedParts.length > 0 ? normalizeIp(forwardedParts[forwardedParts.length - 1]) : null;
  if (lastHop) return lastHop;

  return 'unknown';
}

function buildRateLimit429Response(retryAfterSeconds: number): Response {
  return Response.json(
    { message: 'Too many requests. Please try again shortly.' },
    {
      status: 429,
      headers: {
        'Cache-Control': 'no-store, private',
        'Retry-After': String(Math.max(1, retryAfterSeconds)),
      },
    },
  );
}

function buildRateLimit503Response(): Response {
  return Response.json(
    { message: 'Authentication service is temporarily unavailable. Please try again shortly.' },
    {
      status: 503,
      headers: {
        'Cache-Control': 'no-store, private',
        'Retry-After': '30',
      },
    },
  );
}

/**
 * Process-local sliding-window rate limiter (defense-in-depth layer).
 */
export function enforceRateLimit(
  request: Pick<NextRequest | Request, 'headers'>,
  scope: string,
  limit: number,
  windowMs: number,
  extraKey?: string,
): Response | null {
  const now = Date.now();
  const ip = resolveTrustedClientIp(request);
  const key = extraKey ? `${scope}:${ip}:${extraKey}` : `${scope}:${ip}`;

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    existing.count += 1;
    if (existing.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      return buildRateLimit429Response(retryAfter);
    }
  }

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(k);
      }
    }
    while (buckets.size > MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  return null;
}

/**
 * Distributed PostgreSQL-backed rate limiter via the authenticated NestJS internal
 * rate-limit service, with process-local defense-in-depth and fail-closed 503 handling.
 */
export async function enforceDistributedRateLimit(
  request: Pick<NextRequest | Request, 'headers'>,
  scope: string,
  limit: number,
  windowMs: number,
  identifierOverride?: string,
): Promise<Response | null> {
  const ip = resolveTrustedClientIp(request);
  const identifier = (identifierOverride?.trim().toLowerCase() || ip).slice(0, 320);

  const localBlocked = enforceRateLimit(request, scope, limit, windowMs, identifierOverride);
  if (localBlocked) return localBlocked;

  const internalHeaders = getInternalAuthAuditHeader();
  if (!internalHeaders['x-internal-auth-secret']) {
    if (process.env.NODE_ENV === 'test' && process.env.VITEST) {
      return null;
    }
    console.warn('[RateLimit] INTERNAL_AUTH_AUDIT_SECRET is missing or shorter than 16 characters; failing closed with 503.');
    return buildRateLimit503Response();
  }

  try {
    const decision = await getNestApiClient({ timeoutMs: 25_000 }).request<DistributedRateLimitDecision>(
      '/api/internal/rate-limit/consume',
      {
        method: 'POST',
        headers: internalHeaders,
        body: { scope, identifier, limit, windowMs },
        cache: 'no-store',
      },
    );

    if (!decision.allowed) {
      return buildRateLimit429Response(decision.retryAfterSeconds);
    }
    return null;
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error ? (error as { status?: unknown }).status : undefined;
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[RateLimit] Distributed rate-limit check failed for scope=${scope} (status=${String(status ?? 'unknown')}): ${msg}`);
    return buildRateLimit503Response();
  }
}

export function getInternalAuthAuditHeader(): Record<string, string> {
  const explicit = process.env.INTERNAL_AUTH_AUDIT_SECRET?.trim();
  if (explicit && explicit.length >= 16) {
    return { 'x-internal-auth-secret': explicit };
  }
  return {};
}
