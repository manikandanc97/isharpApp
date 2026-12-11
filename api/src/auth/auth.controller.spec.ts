import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller.js';
import { resolveInternalAuthAuditSecret } from './internal-auth-secret.js';

describe('AuthController login-failed audit security', () => {
  it('rejects unauthenticated external callers without valid x-internal-auth-secret', async () => {
    const auditLogService = { recordSecurityEvent: vi.fn() };
    const controller = new AuthController(auditLogService as never);

    const reqNoSecret = { headers: {}, ip: '127.0.0.1' } as unknown as Request;
    await expect(
      controller.recordFailedLogin(reqNoSecret, { email: 'admin@isharp.in' }),
    ).rejects.toThrow(UnauthorizedException);

    const reqBadSecret = {
      headers: { 'x-internal-auth-secret': 'wrong-secret' },
      ip: '127.0.0.1',
    } as unknown as Request;
    await expect(
      controller.recordFailedLogin(reqBadSecret, { email: 'admin@isharp.in' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(auditLogService.recordSecurityEvent).not.toHaveBeenCalled();
  });

  it('accepts trusted internal secret and sanitizes logged email/reason', async () => {
    process.env.INTERNAL_AUTH_AUDIT_SECRET = 'test-internal-audit-secret-123456';
    const expected = resolveInternalAuthAuditSecret(process.env)!;
    const auditLogService = { recordSecurityEvent: vi.fn().mockResolvedValue(undefined) };
    const controller = new AuthController(auditLogService as never);

    const req = {
      headers: { 'x-internal-auth-secret': expected },
      ip: '127.0.0.1',
    } as unknown as Request;

    await controller.recordFailedLogin(req, {
      email: '  ADMIN@isharp.in\r\n',
      reason: 'Invalid\ncredentials',
    });

    expect(auditLogService.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorEmailOverride: 'admin@isharp.in',
        status: 'FAILED',
      }),
    );
    delete process.env.INTERNAL_AUTH_AUDIT_SECRET;
  });
});
