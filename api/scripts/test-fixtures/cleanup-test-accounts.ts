import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config as loadDotenv } from 'dotenv';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { verifyIsolatedDatabaseConnection } from '../verify-isolated-db.js';
import { assertSafeFixtureManifestTarget } from './test-accounts.config.js';
import type { FixtureManifest } from './provision-test-accounts.js';

const MANIFEST_PATH = path.resolve(
  process.cwd(),
  '.tmp',
  'test-fixtures-manifest.json',
);

function loadIsolatedTestEnv(): void {
  for (const file of ['.env.test', '.env.test.local']) {
    const filePath = path.resolve(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      loadDotenv({ path: filePath, override: true });
    }
  }
}

async function deleteAuthUser(
  supabaseUrl: string,
  serviceRoleKey: string,
  authUserId: string,
): Promise<void> {
  const res = await fetch(`${supabaseUrl}/auth/v1/admin/users/${authUserId}`, {
    method: 'DELETE',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(
      `Failed to delete auth user ${authUserId} (${res.status}): ${text.slice(0, 200)}`,
    );
  }
}

async function main(): Promise<void> {
  loadIsolatedTestEnv();
  const identity = await verifyIsolatedDatabaseConnection();

  if (!fs.existsSync(MANIFEST_PATH)) {
    console.log('[cleanup-test-accounts] No fixture manifest found; nothing to clean up.');
    return;
  }

  const manifest = JSON.parse(
    fs.readFileSync(MANIFEST_PATH, 'utf-8'),
  ) as FixtureManifest;
  assertSafeFixtureManifestTarget(manifest.projectRef, identity.projectRef);

  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!supabaseUrl || !serviceRoleKey || !databaseUrl) {
    throw new Error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL in test env.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
  });

  try {
    const profileIds = manifest.accounts.map((a) => a.profileId);
    const membershipIds = manifest.accounts
      .map((a) => a.membershipId)
      .filter((v): v is string => Boolean(v));
    const trustedIds = manifest.accounts
      .map((a) => a.trustedRecordId)
      .filter((v): v is string => Boolean(v));

    await prisma.$transaction(async (tx) => {
      if (membershipIds.length > 0) {
        await tx.membershipVerificationAudit.deleteMany({
          where: { membershipId: { in: membershipIds } },
        });
        await tx.studentAccessAudit.deleteMany({
          where: { membershipId: { in: membershipIds } },
        });
        await tx.studentIdHistory.deleteMany({
          where: { studentId: { in: membershipIds } },
        });
      }
      if (profileIds.length > 0) {
        await tx.adminAuditLog.deleteMany({
          where: { actorUserId: { in: profileIds } },
        });
        await tx.userRole.deleteMany({
          where: { userProfileId: { in: profileIds } },
        });
      }
      if (membershipIds.length > 0) {
        await tx.institutionMembership.deleteMany({
          where: { id: { in: membershipIds } },
        });
      }
      if (trustedIds.length > 0) {
        await tx.trustedInstitutionStudent.deleteMany({
          where: { id: { in: trustedIds } },
        });
      }
      if (profileIds.length > 0) {
        await tx.userProfile.deleteMany({
          where: { id: { in: profileIds } },
        });
      }
    }, { maxWait: 15_000, timeout: 30_000 });

    for (const account of manifest.accounts) {
      await deleteAuthUser(supabaseUrl, serviceRoleKey, account.authUserId);
    }

    fs.unlinkSync(MANIFEST_PATH);
    console.log(
      `[cleanup-test-accounts] Removed ${manifest.accounts.length} tracked fixture accounts from ${identity.projectRef}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
