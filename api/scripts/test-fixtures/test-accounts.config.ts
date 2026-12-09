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
    email: 'e2e.admin.a@example.com',
    displayName: 'Test Admin A',
    role: 'ADMIN',
    membership: null,
  },
  {
    key: 'admin-b',
    email: 'e2e.admin.b@example.com',
    displayName: 'Test Admin B',
    role: 'ADMIN',
    membership: null,
  },
  {
    key: 'internal-a',
    email: 'e2e.internal.a@example.com',
    displayName: 'Test Internal Student A',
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
    email: 'e2e.internal.b@example.com',
    displayName: 'Test Internal Student B',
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
    email: 'e2e.external.a@example.com',
    displayName: 'Test External Student A',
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
    email: 'e2e.external.b@example.com',
    displayName: 'Test External Student B',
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
