import {
  MembershipVerificationMethod,
  MembershipVerificationStatus,
  StudentCategory,
  StudentPaymentStatus,
} from '../../src/generated/prisma/client.js';

export type FixtureAccountRole = 'ADMIN' | 'STUDENT';

export interface FixtureMembershipSpec {
  studentCategory: StudentCategory;
  status: MembershipVerificationStatus;
  method: MembershipVerificationMethod | null;
  paymentStatus: StudentPaymentStatus;
  paidDaysValid: number | null;
}

export interface TestFixtureAccountSpec {
  key: 'admin-a' | 'admin-b' | 'internal-a' | 'internal-b' | 'external-a' | 'external-b';
  email: string;
  displayName: string;
  role: FixtureAccountRole;
  membership: FixtureMembershipSpec | null;
}

export const APPROVED_TEST_PROJECT_REF = 'kjnkfxerxkualtkmswei';
export const DENIED_PRODUCTION_PROJECT_REF = 'ldaybhncioizkwfybndt';

export const TEST_FIXTURE_ACCOUNTS: readonly TestFixtureAccountSpec[] = [
  {
    key: 'admin-a',
    email: 'admin.primary@example.com',
    displayName: 'Primary Test Admin',
    role: 'ADMIN',
    membership: null,
  },
  {
    key: 'admin-b',
    email: 'admin.secondary@example.com',
    displayName: 'Secondary Test Admin',
    role: 'ADMIN',
    membership: null,
  },
  {
    key: 'internal-a',
    email: 'student.internal.one@example.com',
    displayName: 'Internal Student One',
    role: 'STUDENT',
    membership: {
      studentCategory: StudentCategory.INTERNAL,
      status: MembershipVerificationStatus.VERIFIED,
      method: MembershipVerificationMethod.TRUSTED_ROSTER,
      paymentStatus: StudentPaymentStatus.NOT_REQUIRED,
      paidDaysValid: null,
    },
  },
  {
    key: 'internal-b',
    email: 'student.internal.two@example.com',
    displayName: 'Internal Student Two',
    role: 'STUDENT',
    membership: {
      studentCategory: StudentCategory.INTERNAL,
      status: MembershipVerificationStatus.VERIFIED,
      method: MembershipVerificationMethod.TRUSTED_ROSTER,
      paymentStatus: StudentPaymentStatus.NOT_REQUIRED,
      paidDaysValid: null,
    },
  },
  {
    key: 'external-a',
    email: 'student.external.paid@example.com',
    displayName: 'External Student (Paid)',
    role: 'STUDENT',
    membership: {
      studentCategory: StudentCategory.EXTERNAL,
      status: MembershipVerificationStatus.VERIFIED,
      method: MembershipVerificationMethod.MANUAL_ADMIN,
      paymentStatus: StudentPaymentStatus.PAID,
      paidDaysValid: 30,
    },
  },
  {
    key: 'external-b',
    email: 'student.external.pending@example.com',
    displayName: 'External Student (Pending)',
    role: 'STUDENT',
    membership: {
      studentCategory: StudentCategory.EXTERNAL,
      status: MembershipVerificationStatus.PENDING,
      method: null,
      paymentStatus: StudentPaymentStatus.PENDING,
      paidDaysValid: null,
    },
  },
];

export function assertSafeFixtureManifestTarget(
  manifestProjectRef: string | null | undefined,
  verifiedProjectRef: string | null | undefined,
): void {
  const normalizedManifest = manifestProjectRef?.trim().toLowerCase() ?? '';
  const normalizedVerified = verifiedProjectRef?.trim().toLowerCase() ?? '';

  if (
    !normalizedManifest ||
    normalizedManifest === DENIED_PRODUCTION_PROJECT_REF ||
    normalizedManifest !== APPROVED_TEST_PROJECT_REF
  ) {
    throw new Error(
      `FAIL-CLOSED: Fixture manifest projectRef "${manifestProjectRef ?? ''}" is not the approved test project.`,
    );
  }

  if (normalizedVerified !== normalizedManifest) {
    throw new Error(
      `FAIL-CLOSED: Verified database projectRef "${verifiedProjectRef ?? ''}" does not match manifest "${manifestProjectRef ?? ''}".`,
    );
  }
}
