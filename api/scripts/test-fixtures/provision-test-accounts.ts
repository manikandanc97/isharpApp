import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config as loadDotenv } from 'dotenv';
import {
  PrismaClient,
  StudentCategory,
} from '../../src/generated/prisma/client.js';
import { verifyIsolatedDatabaseConnection } from '../verify-isolated-db.js';
import {
  assertSafeFixtureManifestTarget,
  TEST_FIXTURE_ACCOUNTS,
} from './test-accounts.config.js';

interface SupabaseAuthUser {
  id: string;
  email?: string;
}

export interface ProvisionedAccountRecord {
  key: string;
  email: string;
  role: string;
  category: string | null;
  authUserId: string;
  profileId: string;
  trustedRecordId: string | null;
  membershipId: string | null;
  studentId: string | null;
}

export interface FixtureManifest {
  projectRef: string;
  updatedAt: string;
  accounts: ProvisionedAccountRecord[];
}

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

function upsertEnvLine(filePath: string, key: string, value: string): void {
  const existing = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, 'utf-8')
    : '';
  const lines = existing ? existing.split(/\r?\n/) : [];
  let updated = false;
  const nextLines = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      updated = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!updated) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] === '') {
      nextLines[nextLines.length - 1] = `${key}=${value}`;
    } else {
      nextLines.push(`${key}=${value}`);
    }
  }
  fs.writeFileSync(filePath, `${nextLines.join('\n').replace(/\n+$/, '')}\n`, 'utf-8');
}

function ensureFixturePassword(): string {
  const existing = process.env.E2E_TEST_ACCOUNT_PASSWORD?.trim();
  const password =
    existing && existing.length >= 12
      ? existing
      : `${randomBytes(18).toString('base64url')}!A1a`;

  const apiEnvLocal = path.resolve(process.cwd(), '.env.test.local');
  const webEnvLocal = path.resolve(process.cwd(), '..', 'web', '.env.test.local');
  upsertEnvLine(apiEnvLocal, 'E2E_TEST_ACCOUNT_PASSWORD', password);
  if (fs.existsSync(path.dirname(webEnvLocal))) {
    upsertEnvLine(webEnvLocal, 'E2E_TEST_ACCOUNT_PASSWORD', password);
  }
  return password;
}

async function supabaseAdminRequest<T>(
  supabaseUrl: string,
  serviceRoleKey: string,
  endpoint: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('apikey', serviceRoleKey);
  headers.set('Authorization', `Bearer ${serviceRoleKey}`);

  const res = await fetch(`${supabaseUrl}${endpoint}`, {
    ...init,
    headers,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `Supabase Auth Admin API ${init.method ?? 'GET'} ${endpoint} failed (${res.status}): ${text.slice(0, 200)}`,
    );
  }
  return text ? (JSON.parse(text) as T) : ({} as T);
}

async function listAllAuthUsers(
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<SupabaseAuthUser[]> {
  const users: SupabaseAuthUser[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const res = await supabaseAdminRequest<{ users?: SupabaseAuthUser[] }>(
      supabaseUrl,
      serviceRoleKey,
      `/auth/v1/admin/users?page=${page}&per_page=1000`,
    );
    const batch = res.users ?? [];
    users.push(...batch);
    if (batch.length < 1000) break;
  }
  return users;
}

async function ensureAuthUser(
  supabaseUrl: string,
  serviceRoleKey: string,
  existingByEmail: Map<string, SupabaseAuthUser>,
  existingById: Map<string, SupabaseAuthUser>,
  fallbackAuthUserId: string | undefined,
  email: string,
  displayName: string,
  password: string,
): Promise<SupabaseAuthUser> {
  const existing =
    existingByEmail.get(email.toLowerCase()) ??
    (fallbackAuthUserId ? existingById.get(fallbackAuthUserId) : undefined);
  if (existing) {
    return supabaseAdminRequest<SupabaseAuthUser>(
      supabaseUrl,
      serviceRoleKey,
      `/auth/v1/admin/users/${existing.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          email,
          password,
          email_confirm: true,
          user_metadata: { display_name: displayName },
        }),
      },
    );
  }

  return supabaseAdminRequest<SupabaseAuthUser>(
    supabaseUrl,
    serviceRoleKey,
    '/auth/v1/admin/users',
    {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      }),
    },
  );
}

async function main(): Promise<void> {
  loadIsolatedTestEnv();
  const identity = await verifyIsolatedDatabaseConnection();
  assertSafeFixtureManifestTarget(identity.projectRef, identity.projectRef);

  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!supabaseUrl || !serviceRoleKey || !databaseUrl) {
    throw new Error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL in test env.');
  }

  const password = ensureFixturePassword();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
  });

  try {
    const existingAuthUsers = await listAllAuthUsers(supabaseUrl, serviceRoleKey);
    const authByEmail = new Map(
      existingAuthUsers
        .filter((u) => Boolean(u.email))
        .map((u) => [u.email!.trim().toLowerCase(), u]),
    );
    const authById = new Map(existingAuthUsers.map((u) => [u.id, u]));

    const manifestByKey = new Map<string, ProvisionedAccountRecord>();
    if (fs.existsSync(MANIFEST_PATH)) {
      try {
        const previousManifest = JSON.parse(
          fs.readFileSync(MANIFEST_PATH, 'utf-8'),
        ) as FixtureManifest;
        if (previousManifest.projectRef === identity.projectRef) {
          for (const account of previousManifest.accounts ?? []) {
            manifestByKey.set(account.key, account);
          }
        }
      } catch {
        // Ignore malformed previous manifest and fall back to email lookup.
      }
    }

    const provisioned: ProvisionedAccountRecord[] = [];
    let adminAProfileId: string | null = null;

    for (const spec of TEST_FIXTURE_ACCOUNTS) {
      const previousRecord = manifestByKey.get(spec.key);
      const authUser = await ensureAuthUser(
        supabaseUrl,
        serviceRoleKey,
        authByEmail,
        authById,
        previousRecord?.authUserId,
        spec.email,
        spec.displayName,
        password,
      );

      const record = await prisma.$transaction(async (tx) => {
        const role = await tx.role.findUnique({
          where: { name: spec.role },
          select: { id: true },
        });
        if (!role) {
          throw new Error(`Required role "${spec.role}" does not exist in database.`);
        }

        const profile = await tx.userProfile.upsert({
          where: { authUserId: authUser.id },
          create: {
            authUserId: authUser.id,
            email: spec.email,
            displayName: spec.displayName,
            isActive: true,
          },
          update: {
            email: spec.email,
            displayName: spec.displayName,
            isActive: true,
          },
        });

        await tx.userRole.upsert({
          where: {
            userProfileId_roleId: {
              userProfileId: profile.id,
              roleId: role.id,
            },
          },
          create: {
            userProfileId: profile.id,
            roleId: role.id,
          },
          update: {},
        });

        if (spec.key === 'admin-a') {
          adminAProfileId = profile.id;
        }

        if (!spec.membership) {
          return {
            key: spec.key,
            email: spec.email,
            role: spec.role,
            category: null,
            authUserId: authUser.id,
            profileId: profile.id,
            trustedRecordId: null,
            membershipId: null,
            studentId: null,
          } satisfies ProvisionedAccountRecord;
        }

        const now = new Date();
        let trustedRecordId: string | null = null;
        let trustedStudentId: string | null = null;

        if (spec.membership.studentCategory === StudentCategory.INTERNAL) {
          const existingTrusted = previousRecord?.trustedRecordId
            ? await tx.trustedInstitutionStudent.findUnique({
                where: { id: previousRecord.trustedRecordId },
              })
            : null;
          const trusted = existingTrusted
            ? await tx.trustedInstitutionStudent.update({
                where: { id: existingTrusted.id },
                data: {
                  email: spec.email,
                  fullName: spec.displayName,
                  authUserId: authUser.id,
                  isActive: true,
                },
              })
            : await tx.trustedInstitutionStudent.upsert({
                where: { email: spec.email },
                create: {
                  email: spec.email,
                  fullName: spec.displayName,
                  authUserId: authUser.id,
                  isActive: true,
                },
                update: {
                  fullName: spec.displayName,
                  authUserId: authUser.id,
                  isActive: true,
                },
              });
          trustedRecordId = trusted.id;
          trustedStudentId = trusted.studentId;
        }

        const paidAccessUntil =
          spec.membership.paidDaysValid !== null
            ? new Date(now.getTime() + spec.membership.paidDaysValid * 86_400_000)
            : null;
        const verifiedById =
          spec.membership.method === 'MANUAL_ADMIN' ? adminAProfileId : null;
        const verifiedAt =
          spec.membership.status === 'VERIFIED' ? now : null;

        const membership = await tx.institutionMembership.upsert({
          where: { userId: profile.id },
          create: {
            userId: profile.id,
            ...(trustedStudentId ? { studentId: trustedStudentId } : {}),
            status: spec.membership.status,
            method: spec.membership.method,
            trustedRecordId,
            verifiedById,
            verifiedAt,
            studentCategory: spec.membership.studentCategory,
            paymentStatus: spec.membership.paymentStatus,
            paidAccessUntil,
          },
          update: {
            ...(trustedStudentId ? { studentId: trustedStudentId } : {}),
            status: spec.membership.status,
            method: spec.membership.method,
            trustedRecordId,
            verifiedById,
            verifiedAt,
            studentCategory: spec.membership.studentCategory,
            paymentStatus: spec.membership.paymentStatus,
            paidAccessUntil,
          },
        });

        return {
          key: spec.key,
          email: spec.email,
          role: spec.role,
          category: spec.membership.studentCategory,
          authUserId: authUser.id,
          profileId: profile.id,
          trustedRecordId,
          membershipId: membership.id,
          studentId: membership.studentId,
        } satisfies ProvisionedAccountRecord;
      }, { maxWait: 15_000, timeout: 30_000 });

      provisioned.push(record);
    }

    const manifest: FixtureManifest = {
      projectRef: identity.projectRef!,
      updatedAt: new Date().toISOString(),
      accounts: provisioned,
    };

    fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf-8');

    console.log(
      `[provision-test-accounts] Provisioned ${provisioned.length} fixture accounts in ${identity.projectRef}:`,
    );
    for (const item of provisioned) {
      console.log(
        `  - ${item.key}: ${item.email} role=${item.role} category=${item.category ?? 'N/A'} studentId=${item.studentId ?? 'N/A'}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
