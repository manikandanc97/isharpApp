import { describe, expect, it, vi } from 'vitest';
import { StudentAccessResolver } from './student-access-resolver.service.js';

function serviceWith(tx: Record<string, unknown>) {
  const prisma = {
    userProfile: { findUnique: vi.fn().mockResolvedValue(null) },
    $transaction: (callback: (value: unknown) => unknown) => callback(tx),
  };
  return new StudentAccessResolver(prisma as never);
}

function existingService(profile: Record<string, unknown>) {
  const prisma = {
    userProfile: { findUnique: vi.fn().mockResolvedValue(profile) },
    trustedInstitutionStudent: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  };
  return { service: new StudentAccessResolver(prisma as never), prisma };
}

describe('StudentAccessResolver', () => {
  it('does not open a transaction for an unchanged administrator profile', async () => {
    const profile = {
      id: 'admin-profile',
      email: 'admin@example.com',
      isActive: true,
      userRoles: [{ role: { name: 'ADMIN' } }],
      institutionMembership: null,
    };
    const { service, prisma } = existingService(profile);

    await expect(
      service.resolve('00000000-0000-4000-8000-000000000010', {
        email: 'admin@example.com',
      }),
    ).resolves.toBe(profile);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('coalesces concurrent profile resolutions for the same auth user', async () => {
    const profile = {
      id: 'admin-profile',
      email: 'admin@example.com',
      isActive: true,
      userRoles: [{ role: { name: 'ADMIN' } }],
      institutionMembership: null,
    };
    let release!: (value: typeof profile) => void;
    const query = new Promise<typeof profile>((resolve) => {
      release = resolve;
    });
    const prisma = {
      userProfile: { findUnique: vi.fn().mockReturnValue(query) },
      $transaction: vi.fn(),
    };
    const service = new StudentAccessResolver(prisma as never);
    const payload = { email: 'admin@example.com' };

    const first = service.resolve(
      '00000000-0000-4000-8000-000000000011',
      payload,
    );
    const second = service.resolve(
      '00000000-0000-4000-8000-000000000011',
      payload,
    );
    release(profile);

    await expect(Promise.all([first, second])).resolves.toEqual([
      profile,
      profile,
    ]);
    expect(prisma.userProfile.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('automatically gives an exact active internal email free access', async () => {
    const created = {
      id: 'profile',
      email: 'student@example.com',
      isActive: true,
      userRoles: [{ role: { name: 'STUDENT' } }],
      institutionMembership: { studentCategory: 'INTERNAL' },
    };
    const tx = {
      userProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(created),
      },
      role: { findUnique: vi.fn().mockResolvedValue({ id: 'student-role' }) },
      trustedInstitutionStudent: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'roster',
          studentId: 'ISH-1',
          fullName: 'Student One',
          authUserId: null,
          isActive: true,
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const result = await serviceWith(tx).resolve(
      '00000000-0000-4000-8000-000000000001',
      { email: ' Student@Example.com ' },
    );
    expect(result).toBe(created);
    expect(tx.userProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'student@example.com',
          institutionMembership: {
            create: expect.objectContaining({
              status: 'VERIFIED',
              method: 'TRUSTED_ROSTER',
              studentCategory: 'INTERNAL',
              paymentStatus: 'NOT_REQUIRED',
              verifiedAt: expect.any(Date),
            }),
          },
        }),
      }),
    );
  });

  it('lets the database assign an unmatched external student code', async () => {
    const tx = {
      userProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'external' }),
      },
      role: { findUnique: vi.fn().mockResolvedValue({ id: 'student-role' }) },
      trustedInstitutionStudent: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    await serviceWith(tx).resolve('00000000-0000-4000-8000-000000000002', {
      email: 'outside@example.com',
    });
    expect(tx.userProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          institutionMembership: {
            create: expect.objectContaining({
              status: 'PENDING',
              method: null,
              trustedRecordId: null,
              verifiedAt: null,
              studentCategory: 'EXTERNAL',
              paymentStatus: 'PENDING',
            }),
          },
        }),
      }),
    );
  });

  it('stores a normalized phone for phone-only student registration', async () => {
    const tx = {
      userProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'phone-student' }),
      },
      role: { findUnique: vi.fn().mockResolvedValue({ id: 'student-role' }) },
    };
    await serviceWith(tx).resolve('00000000-0000-4000-8000-000000000020', {
      phone: '+91 (987) 654-3210',
    });
    expect(tx.userProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: null,
          phone: '+919876543210',
          institutionMembership: {
            create: expect.objectContaining({
              studentCategory: 'EXTERNAL',
              paymentStatus: 'PENDING',
            }),
          },
        }),
      }),
    );
  });

  it('repairs a legacy internal membership that still has an external student ID', async () => {
    const authUserId = '00000000-0000-4000-8000-000000000003';
    const membership = {
      id: 'membership-id',
      studentId: `EXT-${authUserId.toUpperCase()}`,
      studentCategory: 'INTERNAL',
      paymentStatus: 'NOT_REQUIRED',
      paidAccessUntil: null,
      trustedRecordId: 'roster-id',
    };
    const profile = {
      id: 'profile-id',
      email: 'student@example.com',
      isActive: true,
      userRoles: [{ role: { name: 'STUDENT' } }],
      institutionMembership: membership,
    };
    const roster = {
      id: 'roster-id',
      studentId: 'ISA002',
      authUserId,
      isActive: true,
    };
    const repaired = {
      ...profile,
      institutionMembership: { ...membership, studentId: 'ISA002' },
    };
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ code: 'EXT-011' }]),
      userProfile: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(profile)
          .mockResolvedValueOnce(repaired),
      },
      trustedInstitutionStudent: {
        findUnique: vi.fn().mockResolvedValue(roster),
        update: vi.fn(),
      },
      institutionMembership: {
        update: vi.fn().mockResolvedValue(repaired.institutionMembership),
      },
      studentAccessAudit: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = {
      userProfile: { findUnique: vi.fn().mockResolvedValue(profile) },
      trustedInstitutionStudent: {
        findUnique: vi.fn().mockResolvedValue(roster),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const service = new StudentAccessResolver(prisma as never);

    await expect(
      service.resolve(authUserId, { email: 'student@example.com' }),
    ).resolves.toBe(repaired);
    expect(tx.institutionMembership.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'membership-id' },
        data: expect.objectContaining({ studentId: 'ISA002' }),
      }),
    );
    expect(tx.studentAccessAudit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        membershipId: 'membership-id',
        reason: 'AUTO_INTERNAL_EMAIL_ROSTER_MATCH',
      }),
    });
  });

  it('skips the second roster query for an active, already-linked internal student', async () => {
    const authUserId = '00000000-0000-4000-8000-000000000004';
    const profile = {
      id: 'internal-profile',
      email: 'internal@example.com',
      phone: null,
      isActive: true,
      userRoles: [{ role: { name: 'STUDENT' } }],
      institutionMembership: {
        id: 'membership-id',
        studentId: 'ISA010',
        status: 'VERIFIED',
        studentCategory: 'INTERNAL',
        paymentStatus: 'NOT_REQUIRED',
        paidAccessUntil: null,
        trustedRecordId: 'roster-id',
        trustedRecord: {
          id: 'roster-id',
          studentId: 'ISA010',
          email: 'internal@example.com',
          authUserId,
          isActive: true,
        },
      },
    };
    const { service, prisma } = existingService(profile);

    await expect(
      service.resolve(authUserId, { email: 'internal@example.com' }),
    ).resolves.toBe(profile);
    expect(prisma.userProfile.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.trustedInstitutionStudent.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('immediately revokes internal access when the joined trustedRecord is deactivated', async () => {
    const authUserId = '00000000-0000-4000-8000-000000000005';
    const membership = {
      id: 'membership-id',
      studentId: 'ISA011',
      status: 'VERIFIED',
      studentCategory: 'INTERNAL',
      paymentStatus: 'NOT_REQUIRED',
      paidAccessUntil: null,
      trustedRecordId: 'roster-id',
      trustedRecord: {
        id: 'roster-id',
        studentId: 'ISA011',
        email: 'revoked@example.com',
        authUserId,
        isActive: false,
      },
    };
    const profile = {
      id: 'profile-id',
      email: 'revoked@example.com',
      phone: null,
      isActive: true,
      userRoles: [{ role: { name: 'STUDENT' } }],
      institutionMembership: membership,
    };
    const downgraded = {
      ...profile,
      institutionMembership: {
        ...membership,
        studentId: 'EXT-011',
        status: 'PENDING',
        studentCategory: 'EXTERNAL',
        paymentStatus: 'PENDING',
        trustedRecordId: null,
        trustedRecord: null,
      },
    };
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ studentCode: 'EXT-011' }]),
      userProfile: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(profile)
          .mockResolvedValueOnce(downgraded),
      },
      trustedInstitutionStudent: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'roster-id',
          studentId: 'ISA011',
          authUserId,
          isActive: false,
        }),
      },
      institutionMembership: {
        update: vi.fn().mockResolvedValue(downgraded.institutionMembership),
      },
      studentAccessAudit: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = {
      userProfile: { findUnique: vi.fn().mockResolvedValue(profile) },
      trustedInstitutionStudent: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'roster-id',
          studentId: 'ISA011',
          authUserId,
          isActive: false,
        }),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const service = new StudentAccessResolver(prisma as never);

    await expect(
      service.resolve(authUserId, { email: 'revoked@example.com' }),
    ).resolves.toBe(downgraded);
    expect(tx.institutionMembership.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'membership-id' },
        data: expect.objectContaining({
          studentCategory: 'EXTERNAL',
          paymentStatus: 'PENDING',
          trustedRecordId: null,
        }),
      }),
    );
  });
});
