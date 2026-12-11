import * as fs from 'node:fs';
import * as path from 'node:path';
import assert from 'node:assert/strict';
import { PrismaPg } from '@prisma/adapter-pg';
import { config as loadDotenv } from 'dotenv';
import {
  MembershipVerificationStatus,
  PrismaClient,
  StudentPaymentStatus,
} from '../../src/generated/prisma/client.js';
import { assertIsolatedEnvironmentConsistency } from '../verify-isolated-db.js';
import { assertSafeFixtureManifestTarget } from './test-accounts.config.js';

interface Manifest {
  projectRef: string;
  accounts: Array<{
    key: string;
    email: string;
    role: string;
    category: string | null;
    authUserId: string;
    profileId: string;
    trustedRecordId: string | null;
    membershipId: string | null;
    studentId: string | null;
  }>;
}

function loadIsolatedTestEnv(): void {
  for (const file of ['.env.test', '.env.test.local']) {
    const filePath = path.resolve(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      loadDotenv({ path: filePath, override: true });
    }
  }
}

async function getAccessToken(
  supabaseUrl: string,
  anonKey: string,
  email: string,
  password: string,
): Promise<string> {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Supabase login failed for ${email}`);
  const data = (await res.json()) as { access_token?: string };
  assert.ok(data.access_token, `Missing access_token for ${email}`);
  return data.access_token;
}

async function apiGet(
  baseUrl: string,
  pathname: string,
  token: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${baseUrl}${pathname}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  return {
    status: res.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
  };
}

async function main(): Promise<void> {
  loadIsolatedTestEnv();
  const connectionString = process.env.DATABASE_URL?.trim();
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  const password = process.env.E2E_TEST_ACCOUNT_PASSWORD?.trim();
  const apiBase = 'http://localhost:4001';
  const webBase = 'http://localhost:3000';

  assert.ok(connectionString, 'DATABASE_URL must be set');
  assert.ok(supabaseUrl, 'SUPABASE_URL must be set');
  assert.ok(anonKey, 'SUPABASE_ANON_KEY must be set');
  assert.ok(password, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  const verified = assertIsolatedEnvironmentConsistency(process.env);
  const manifestPath = path.resolve(
    process.cwd(),
    '.tmp',
    'test-fixtures-manifest.json',
  );
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Manifest;
  assertSafeFixtureManifestTarget(manifest.projectRef, verified.projectRef);

  const byKey = Object.fromEntries(manifest.accounts.map((a) => [a.key, a]));
  const adapter = new PrismaPg({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 20_000,
    idleTimeoutMillis: 5_000,
  });
  const prisma = new PrismaClient({ adapter });

  try {
    const internalAToken = await getAccessToken(
      supabaseUrl,
      anonKey,
      byKey['internal-a'].email,
      password,
    );
    const internalBToken = await getAccessToken(
      supabaseUrl,
      anonKey,
      byKey['internal-b'].email,
      password,
    );
    const externalAToken = await getAccessToken(
      supabaseUrl,
      anonKey,
      byKey['external-a'].email,
      password,
    );
    const externalBToken = await getAccessToken(
      supabaseUrl,
      anonKey,
      byKey['external-b'].email,
      password,
    );

    // 1. Internal verified & active (internal-a baseline)
    {
      const me = await apiGet(apiBase, '/api/auth/me', internalAToken);
      assert.equal(me.status, 200);
      assert.equal(
        (me.body.studentAccess as { hasLearningAccess?: boolean })?.hasLearningAccess,
        true,
      );
      const learning = await apiGet(apiBase, '/api/learning', internalAToken);
      assert.equal(learning.status, 200);
      const dash = await apiGet(apiBase, '/api/student/dashboard', internalAToken);
      assert.equal(dash.status, 200);
      const webSession = await apiGet(webBase, '/api/session', internalAToken);
      assert.equal(webSession.status, 200);
      console.log('PASS: Internal verified and active (internal-a)');
    }

    // 2. Internal revoked (internal-b temporary mutation + restore)
    {
      const origMembership = await prisma.institutionMembership.findUniqueOrThrow({
        where: { id: byKey['internal-b'].membershipId! },
      });
      const origRoster = await prisma.trustedInstitutionStudent.findUniqueOrThrow({
        where: { id: byKey['internal-b'].trustedRecordId! },
      });
      try {
        await prisma.institutionMembership.update({
          where: { id: origMembership.id },
          data: {
            status: MembershipVerificationStatus.REVOKED,
            verifiedAt: null,
            verifiedById: null,
          },
        });
        const me = await apiGet(apiBase, '/api/auth/me', internalBToken);
        assert.equal(me.status, 200);
        assert.equal(
          (me.body.studentAccess as { hasLearningAccess?: boolean })?.hasLearningAccess,
          false,
        );
        const learning = await apiGet(apiBase, '/api/learning', internalBToken);
        assert.equal(learning.status, 403);
        assert.match(String(learning.body.message), /not active/i);
        const dash = await apiGet(apiBase, '/api/student/dashboard', internalBToken);
        assert.equal(dash.status, 403);
        console.log('PASS: Internal revoked (internal-b)');
      } finally {
        await prisma.trustedInstitutionStudent.update({
          where: { id: origRoster.id },
          data: { isActive: origRoster.isActive },
        });
        await prisma.institutionMembership.update({
          where: { id: origMembership.id },
          data: {
            status: origMembership.status,
            method: origMembership.method,
            studentCategory: origMembership.studentCategory,
            paymentStatus: origMembership.paymentStatus,
            paidAccessUntil: origMembership.paidAccessUntil,
            verifiedAt: origMembership.verifiedAt,
            verifiedById: origMembership.verifiedById,
          },
        });
      }
    }

    // 3. External verified & paid (external-a baseline)
    {
      const me = await apiGet(apiBase, '/api/auth/me', externalAToken);
      assert.equal(me.status, 200);
      assert.equal(
        (me.body.studentAccess as { hasLearningAccess?: boolean })?.hasLearningAccess,
        true,
      );
      const learning = await apiGet(apiBase, '/api/learning', externalAToken);
      assert.equal(learning.status, 200);
      const dash = await apiGet(apiBase, '/api/student/dashboard', externalAToken);
      assert.equal(dash.status, 200);
      console.log('PASS: External verified and paid (external-a)');
    }

    // 4. External expired paid access (external-a temporary mutation + restore)
    {
      const orig = await prisma.institutionMembership.findUniqueOrThrow({
        where: { id: byKey['external-a'].membershipId! },
      });
      try {
        await prisma.institutionMembership.update({
          where: { id: orig.id },
          data: {
            paymentStatus: StudentPaymentStatus.EXPIRED,
            paidAccessUntil: new Date('2025-01-01T00:00:00Z'),
          },
        });
        const me = await apiGet(apiBase, '/api/auth/me', externalAToken);
        assert.equal(me.status, 200);
        assert.equal(
          (me.body.studentAccess as { hasLearningAccess?: boolean })?.hasLearningAccess,
          false,
        );
        const learning = await apiGet(apiBase, '/api/learning', externalAToken);
        assert.equal(learning.status, 403);
        assert.match(String(learning.body.message), /active paid plan/i);
        const dash = await apiGet(apiBase, '/api/student/dashboard', externalAToken);
        assert.equal(dash.status, 403);
        console.log('PASS: External expired paid access (external-a)');
      } finally {
        await prisma.institutionMembership.update({
          where: { id: orig.id },
          data: {
            paymentStatus: orig.paymentStatus,
            paidAccessUntil: orig.paidAccessUntil,
          },
        });
      }
    }

    // 5. External pending & unpaid (external-b baseline)
    {
      const me = await apiGet(apiBase, '/api/auth/me', externalBToken);
      assert.equal(me.status, 200);
      assert.equal(
        (me.body.studentAccess as { hasLearningAccess?: boolean })?.hasLearningAccess,
        false,
      );
      const learning = await apiGet(apiBase, '/api/learning', externalBToken);
      assert.equal(learning.status, 403);
      assert.match(String(learning.body.message), /active paid plan/i);
      const dash = await apiGet(apiBase, '/api/student/dashboard', externalBToken);
      assert.equal(dash.status, 403);
      console.log('PASS: External pending and unpaid (external-b)');
    }

    // 6. External rejected & revoked (external-b temporary mutations + restore)
    {
      const orig = await prisma.institutionMembership.findUniqueOrThrow({
        where: { id: byKey['external-b'].membershipId! },
      });
      try {
        for (const status of [
          MembershipVerificationStatus.REJECTED,
          MembershipVerificationStatus.REVOKED,
        ]) {
          await prisma.institutionMembership.update({
            where: { id: orig.id },
            data: { status, verifiedAt: null, verifiedById: null },
          });
          const me = await apiGet(apiBase, '/api/auth/me', externalBToken);
          assert.equal(me.status, 200);
          assert.equal(
            (me.body.studentAccess as { hasLearningAccess?: boolean })?.hasLearningAccess,
            false,
          );
          const learning = await apiGet(apiBase, '/api/learning', externalBToken);
          assert.equal(learning.status, 403);
          assert.match(String(learning.body.message), /not active/i);
          const dash = await apiGet(apiBase, '/api/student/dashboard', externalBToken);
          assert.equal(dash.status, 403);
          console.log(`PASS: External ${status} (external-b)`);
        }
      } finally {
        await prisma.institutionMembership.update({
          where: { id: orig.id },
          data: {
            status: orig.status,
            verifiedAt: orig.verifiedAt,
            verifiedById: orig.verifiedById,
          },
        });
      }
    }

    // 7. Disabled user profile (external-b temporary mutation + restore)
    {
      const origProfile = await prisma.userProfile.findUniqueOrThrow({
        where: { id: byKey['external-b'].profileId },
      });
      try {
        await prisma.userProfile.update({
          where: { id: origProfile.id },
          data: { isActive: false },
        });
        const me = await apiGet(apiBase, '/api/auth/me', externalBToken);
        assert.equal(me.status, 403);
        assert.match(String(me.body.message), /inactive/i);
        const learning = await apiGet(apiBase, '/api/learning', externalBToken);
        assert.equal(learning.status, 403);
        const webSession = await apiGet(webBase, '/api/session', externalBToken);
        assert.equal(webSession.status, 403);
        console.log('PASS: Disabled user profile (external-b)');
      } finally {
        await prisma.userProfile.update({
          where: { id: origProfile.id },
          data: { isActive: origProfile.isActive },
        });
      }
    }

    // 8. Verify baseline restoration for all 6 accounts
    const restoredProfiles = await prisma.userProfile.findMany({
      where: { id: { in: manifest.accounts.map((a) => a.profileId) } },
      include: { institutionMembership: true },
    });
    for (const p of restoredProfiles) {
      assert.equal(p.isActive, true, `${p.email} must be active`);
    }
    const ib = restoredProfiles.find((p) => p.email === byKey['internal-b'].email);
    assert.equal(ib?.institutionMembership?.status, 'VERIFIED');
    const ea = restoredProfiles.find((p) => p.email === byKey['external-a'].email);
    assert.equal(ea?.institutionMembership?.paymentStatus, 'PAID');
    const eb = restoredProfiles.find((p) => p.email === byKey['external-b'].email);
    assert.equal(eb?.institutionMembership?.status, 'PENDING');
    assert.equal(eb?.institutionMembership?.paymentStatus, 'PENDING');
    console.log('PASS: All 6 dummy accounts verified at Phase 1.4 baseline');
  } finally {
    await prisma.$disconnect();
  }
}

void main();
