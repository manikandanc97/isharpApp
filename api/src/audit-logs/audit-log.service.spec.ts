import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  diffChangedFields,
  escapeCsvCell,
  normalizeIpAddress,
  sanitizeAuditRecordPayload,
} from './audit-log.sanitizer.js';
import { AuditLogService } from './audit-log.service.js';
import { AUDIT_ACTIONS, AUDIT_MODULES } from './audit-log.types.js';

describe('audit-log.sanitizer', () => {
  it('redacts sensitive fields recursively including nested objects', () => {
    const sanitized = sanitizeAuditRecordPayload({
      institutionName: 'iSharp',
      password: 'secret-password',
      nested: {
        otp: '123456',
        accessToken: 'jwt-token',
        correctOption: 'A',
        safeField: 'kept',
      },
    });

    expect(sanitized).toEqual({
      institutionName: 'iSharp',
      password: '[REDACTED]',
      nested: {
        otp: '[REDACTED]',
        accessToken: '[REDACTED]',
        correctOption: '[REDACTED]',
        safeField: 'kept',
      },
    });
  });

  it('computes only changed non-sensitive fields', () => {
    const diff = diffChangedFields(
      { title: 'Old Test', durationMinutes: 90, password: 'a' },
      { title: 'Old Test', durationMinutes: 180, password: 'b' },
      ['title', 'durationMinutes', 'password'],
    );
    expect(diff.previousValues).toEqual({ durationMinutes: 90 });
    expect(diff.newValues).toEqual({ durationMinutes: 180 });
  });

  it('protects CSV cells against formula injection', () => {
    expect(escapeCsvCell('=CMD()')).toBe('"\'=CMD()"');
    expect(escapeCsvCell('+123')).toBe('"\'+123"');
    expect(escapeCsvCell('-123')).toBe('"\'-123"');
    expect(escapeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(escapeCsvCell('Normal "text"')).toBe('"Normal ""text"""');
  });

  it('normalizes IPv4/IPv6 and rejects invalid IPs', () => {
    expect(normalizeIpAddress('::ffff:192.168.1.10')).toBe('192.168.1.10');
    expect(normalizeIpAddress('2001:db8::1')).toBe('2001:db8::1');
    expect(normalizeIpAddress('not-an-ip, 1.2.3.4')).toBeNull();
  });
});

describe('AuditLogService', () => {
  it('persists inside a provided transaction delegate and propagates errors', async () => {
    const create = vi.fn().mockRejectedValue(new Error('DB write failed'));
    const prismaCreate = vi.fn();
    const prisma = { adminAuditLog: { create: prismaCreate } } as unknown as PrismaService;
    const tx = { adminAuditLog: { create } } as unknown as PrismaService;

    const service = new AuditLogService(prisma);
    await expect(
      service.record(
        {
          actor: { profileId: 'u1', email: 'admin@isharp.in', roles: ['ADMIN'] },
          action: AUDIT_ACTIONS.CREATE,
          module: AUDIT_MODULES.QUESTION_BANK,
          details: 'Created question.',
        },
        tx,
      ),
    ).rejects.toThrow('DB write failed');
    expect(create).toHaveBeenCalledTimes(1);
    expect(prismaCreate).not.toHaveBeenCalled();
  });

  it('exports filtered CSV and records EXPORT audit log', async () => {
    const now = new Date('2026-11-29T06:00:00.000Z');
    const findMany = vi.fn().mockResolvedValueOnce([
      {
        id: 'log-1',
        createdAt: now,
        actorName: 'Admin',
        actorEmail: 'admin@isharp.in',
        actorRole: 'SUPERADMIN',
        module: 'ROLES',
        action: 'UPDATE',
        details: '=HYPERLINK("bad")',
        status: 'SUCCESS',
        targetEntityType: 'Role',
        targetEntityName: 'ADMIN',
        targetEntityId: 'role-1',
        ipAddress: '10.0.0.1',
      },
    ]);
    const create = vi.fn().mockResolvedValue({ id: 'export-log' });
    const prisma = {
      adminAuditLog: { findMany, create },
    } as unknown as PrismaService;

    const service = new AuditLogService(prisma);
    const result = await service.exportCsv(
      { module: 'ROLES' },
      { profileId: 'u1', email: 'admin@isharp.in', roles: ['SUPERADMIN'] },
    );

    expect(result.count).toBe(1);
    expect(result.csv).toContain('"\'=HYPERLINK(""bad"")"');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'EXPORT',
          module: 'AUDIT_LOGS',
        }),
      }),
    );
  });
});
