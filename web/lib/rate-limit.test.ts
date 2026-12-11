import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { enforceDistributedRateLimit, enforceRateLimit } from './rate-limit';

describe('enforceRateLimit', () => {
  it('allows requests within the limit and returns 429 with Retry-After once exceeded', async () => {
    const scope = `test-scope-${Date.now()}`;
    const makeReq = () =>
      new Request('https://app.isharp.in/api/auth/login', {
        method: 'POST',
        headers: { 'x-real-ip': '203.0.113.10' },
      });

    expect(enforceRateLimit(makeReq(), scope, 2, 60_000)).toBeNull();
    expect(enforceRateLimit(makeReq(), scope, 2, 60_000)).toBeNull();
    const blocked = enforceRateLimit(makeReq(), scope, 2, 60_000);
    expect(blocked).not.toBeNull();
    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
  });
});

describe('enforceDistributedRateLimit', () => {
  const originalSecret = process.env.INTERNAL_AUTH_AUDIT_SECRET;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalSecret === undefined) {
      delete process.env.INTERNAL_AUTH_AUDIT_SECRET;
    } else {
      process.env.INTERNAL_AUTH_AUDIT_SECRET = originalSecret;
    }
  });

  it('calls the internal backend rate-limit service and returns 429 with Retry-After when denied', async () => {
    process.env.INTERNAL_AUTH_AUDIT_SECRET = 'test-internal-secret-123456';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({
        allowed: false,
        count: 11,
        limit: 10,
        remaining: 0,
        resetAt: new Date(Date.now() + 30_000).toISOString(),
        retryAfterSeconds: 30,
      }),
    );

    const req = new Request('https://app.isharp.in/api/auth/login', {
      method: 'POST',
      headers: { 'x-real-ip': '203.0.113.55' },
    });

    const blocked = await enforceDistributedRateLimit(
      req,
      `dist-denied-${Date.now()}`,
      10,
      60_000,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get('retry-after')).toBe('30');
  });

  it('fails closed with 503 when the backend rate-limit service is unavailable', async () => {
    process.env.INTERNAL_AUTH_AUDIT_SECRET = 'test-internal-secret-123456';
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));

    const req = new Request('https://app.isharp.in/api/auth/login', {
      method: 'POST',
      headers: { 'x-real-ip': '203.0.113.56' },
    });

    const res = await enforceDistributedRateLimit(
      req,
      `dist-down-${Date.now()}`,
      10,
      60_000,
    );

    expect(res?.status).toBe(503);
  });
});
