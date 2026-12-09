import { describe, expect, it } from 'vitest';
import {
  MembershipVerificationMethod,
  MembershipVerificationStatus,
  StudentCategory,
  StudentPaymentStatus,
} from '../../src/generated/prisma/client.js';
import { hasStudentLearningAccess } from '../../src/auth/student-learning-access.policy.js';
import {
  assertSafeFixtureManifestTarget,
  TEST_FIXTURE_ACCOUNTS,
} from './test-accounts.config.js';

describe('Phase 1.4 test fixture accounts config', () => {
  it('defines the 6 required synthetic dummy accounts with unique @example.com emails', () => {
    expect(TEST_FIXTURE_ACCOUNTS).toHaveLength(6);

    const keys = TEST_FIXTURE_ACCOUNTS.map((a) => a.key);
    const emails = TEST_FIXTURE_ACCOUNTS.map((a) => a.email);
    expect(new Set(keys).size).toBe(6);
    expect(new Set(emails).size).toBe(6);

    for (const account of TEST_FIXTURE_ACCOUNTS) {
      expect(account.email).toMatch(/@example\.com$/);
      expect(account.email).toBe(account.email.toLowerCase());
    }
  });

  it('assigns exact roles, categories, and access states for all 6 accounts', () => {
    const byKey = new Map(TEST_FIXTURE_ACCOUNTS.map((a) => [a.key, a]));

    expect(byKey.get('admin-a')?.role).toBe('ADMIN');
    expect(byKey.get('admin-b')?.role).toBe('ADMIN');

    for (const key of ['internal-a', 'internal-b'] as const) {
      const student = byKey.get(key);
      expect(student?.role).toBe('STUDENT');
      expect(student?.membership).toEqual({
        studentCategory: StudentCategory.INTERNAL,
        status: MembershipVerificationStatus.VERIFIED,
        method: MembershipVerificationMethod.TRUSTED_ROSTER,
        paymentStatus: StudentPaymentStatus.NOT_REQUIRED,
        paidDaysValid: null,
      });
      expect(
        hasStudentLearningAccess({
          studentCategory: student!.membership!.studentCategory,
          status: student!.membership!.status,
          paymentStatus: student!.membership!.paymentStatus,
          paidAccessUntil: null,
        }),
      ).toBe(true);
    }

    const extA = byKey.get('external-a');
    expect(extA?.role).toBe('STUDENT');
    expect(extA?.membership?.studentCategory).toBe(StudentCategory.EXTERNAL);
    expect(extA?.membership?.status).toBe(MembershipVerificationStatus.VERIFIED);
    expect(extA?.membership?.method).toBe(MembershipVerificationMethod.MANUAL_ADMIN);
    expect(extA?.membership?.paymentStatus).toBe(StudentPaymentStatus.PAID);
    expect(extA?.membership?.paidDaysValid).toBeGreaterThan(0);
    expect(
      hasStudentLearningAccess({
        studentCategory: extA!.membership!.studentCategory,
        status: extA!.membership!.status,
        paymentStatus: extA!.membership!.paymentStatus,
        paidAccessUntil: new Date(Date.now() + 86_400_000),
      }),
    ).toBe(true);

    const extB = byKey.get('external-b');
    expect(extB?.role).toBe('STUDENT');
    expect(extB?.membership?.studentCategory).toBe(StudentCategory.EXTERNAL);
    expect(extB?.membership?.status).toBe(MembershipVerificationStatus.PENDING);
    expect(extB?.membership?.method).toBeNull();
    expect(extB?.membership?.paymentStatus).toBe(StudentPaymentStatus.PENDING);
    expect(extB?.membership?.paidDaysValid).toBeNull();
    expect(
      hasStudentLearningAccess({
        studentCategory: extB!.membership!.studentCategory,
        status: extB!.membership!.status,
        paymentStatus: extB!.membership!.paymentStatus,
        paidAccessUntil: null,
      }),
    ).toBe(false);
  });

  it('fails closed when manifest targets production or mismatched project ref', () => {
    expect(() => assertSafeFixtureManifestTarget('ldaybhncioizkwfybndt', 'kjnkfxerxkualtkmswei')).toThrow(
      /FAIL-CLOSED/,
    );
    expect(() => assertSafeFixtureManifestTarget('otherref1234567890', 'kjnkfxerxkualtkmswei')).toThrow(
      /FAIL-CLOSED/,
    );
    expect(() => assertSafeFixtureManifestTarget('kjnkfxerxkualtkmswei', 'kjnkfxerxkualtkmswei')).not.toThrow();
  });
});
