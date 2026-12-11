import { HttpStatus, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { RateLimitController } from './rate-limit.controller.js';
import { RateLimitService } from './rate-limit.service.js';

describe('RateLimitService', () => {
  it('builds bounded, privacy-preserving keys without storing raw PII', () => {
    const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn() } as never;
    const service = new RateLimitService(prisma);

    const key = service.buildBucketKey('auth:login', 'student.secret@example.com');
    expect(key).toMatch(/^auth:login:[0-9a-f]{32}$/);
    expect(key).not.toContain('student.secret@example.com');
    expect(key.length).toBeLessThanOrEqual(180);

    const prevSecret = process.env.RATE_LIMIT_HASH_SECRET;
    process.env.RATE_LIMIT_HASH_SECRET = 'secret-key-one-1234567890';
    const key1 = service.buildBucketKey('auth:login', 'student.secret@example.com');
    process.env.RATE_LIMIT_HASH_SECRET = 'secret-key-two-1234567890';
    const key2 = service.buildBucketKey('auth:login', 'student.secret@example.com');
    if (prevSecret === undefined) {
      delete process.env.RATE_LIMIT_HASH_SECRET;
    } else {
      process.env.RATE_LIMIT_HASH_SECRET = prevSecret;
    }
    expect(key1).not.toBe(key2);
  });

  it('allows requests within the limit and returns remaining count', async () => {
    const future = new Date(Date.now() + 60_000);
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ count: 2, reset_at: future }]),
      $executeRaw: vi.fn().mockResolvedValue(0),
    } as never;
    const service = new RateLimitService(prisma);

    const decision = await service.consume({
      scope: 'auth:login',
      identifier: '203.0.113.10',
      limit: 10,
      windowMs: 60_000,
    });

    expect(decision.allowed).toBe(true);
    expect(decision.count).toBe(2);
    expect(decision.remaining).toBe(8);
    expect(decision.retryAfterSeconds).toBe(0);
  });

  it('throws 429 Too Many Requests when limit is exceeded', async () => {
    const future = new Date(Date.now() + 45_000);
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ count: 11, reset_at: future }]),
      $executeRaw: vi.fn().mockResolvedValue(0),
    } as never;
    const service = new RateLimitService(prisma);

    await expect(
      service.consumeOrThrow({
        scope: 'auth:login',
        identifier: '203.0.113.10',
        limit: 10,
        windowMs: 60_000,
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
  });

  it('fails closed with 503 ServiceUnavailableException when PostgreSQL is unavailable', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('Connection refused')),
      $executeRaw: vi.fn(),
    } as never;
    const service = new RateLimitService(prisma);

    await expect(
      service.consume({
        scope: 'auth:login',
        identifier: '203.0.113.10',
        limit: 10,
        windowMs: 60_000,
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('RateLimitController', () => {
  it('rejects requests without a valid internal secret', async () => {
    process.env.INTERNAL_AUTH_AUDIT_SECRET = 'super-secret-internal-key-12345';
    const service = { consume: vi.fn() } as never;
    const controller = new RateLimitController(service);

    await expect(
      controller.consume(
        { headers: {} } as never,
        { scope: 'auth:login', identifier: '1.2.3.4', limit: 10, windowMs: 60_000 },
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('forwards valid internal consume requests to RateLimitService', async () => {
    process.env.INTERNAL_AUTH_AUDIT_SECRET = 'super-secret-internal-key-12345';
    const consume = vi.fn().mockResolvedValue({
      allowed: true,
      count: 1,
      limit: 10,
      remaining: 9,
      resetAt: new Date().toISOString(),
      retryAfterSeconds: 0,
    });
    const controller = new RateLimitController({ consume } as never);

    const res = await controller.consume(
      { headers: { 'x-internal-auth-secret': 'super-secret-internal-key-12345' } } as never,
      { scope: 'auth:login', identifier: '1.2.3.4', limit: 10, windowMs: 60_000 },
    );

    expect(res.allowed).toBe(true);
    expect(consume).toHaveBeenCalledWith({
      scope: 'auth:login',
      identifier: '1.2.3.4',
      limit: 10,
      windowMs: 60_000,
    });
  });
});
