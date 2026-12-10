import * as fs from 'node:fs';
import * as path from 'node:path';
import assert from 'node:assert/strict';
import { PrismaPg } from '@prisma/adapter-pg';
import { config as loadDotenv } from 'dotenv';
import {
  PrismaClient,
  StudentCategory,
  StudentPaymentStatus,
} from '../../src/generated/prisma/client.js';
import { assertIsolatedEnvironmentConsistency } from '../verify-isolated-db.js';
import { assertSafeFixtureManifestTarget } from './test-accounts.config.js';

interface BaselineManifest {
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

interface Phase3Manifest {
  projectRef: string;
  createdAt: string;
  profileIds: string[];
  membershipIds: string[];
  trustedRecordIds: string[];
  courseIds: string[];
}

const PHASE3_MANIFEST_PATH = path.resolve(
  process.cwd(),
  '.tmp',
  'phase3-fixtures-manifest.json',
);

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
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(20_000),
      });
      assert.equal(res.status, 200, `Supabase login failed for ${email}`);
      const data = (await res.json()) as { access_token?: string };
      assert.ok(data.access_token, `Missing access_token for ${email}`);
      return data.access_token;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function apiReq(
  baseUrl: string,
  method: string,
  pathname: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; body: Record<string, unknown>; text: string }> {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { raw: text };
    }
  }
  return { status: res.status, body: parsed, text };
}

async function withDbRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function cleanupPhase3Records(
  prisma: PrismaClient,
  tracked: Phase3Manifest,
): Promise<void> {
  const targetEntityIds = [
    ...tracked.profileIds,
    ...tracked.membershipIds,
    ...tracked.trustedRecordIds,
    ...tracked.courseIds,
  ];
  if (targetEntityIds.length > 0) {
    await withDbRetry(() =>
      prisma.adminAuditLog.deleteMany({
        where: { targetEntityId: { in: targetEntityIds } },
      }),
    );
  }

  if (tracked.membershipIds.length > 0) {
    await withDbRetry(() =>
      prisma.studentAccessAudit.deleteMany({
        where: { membershipId: { in: tracked.membershipIds } },
      }),
    );
    await withDbRetry(() =>
      prisma.membershipVerificationAudit.deleteMany({
        where: { membershipId: { in: tracked.membershipIds } },
      }),
    );
    await withDbRetry(() =>
      prisma.studentIdHistory.deleteMany({
        where: { studentId: { in: tracked.membershipIds } },
      }),
    );
    await withDbRetry(() =>
      prisma.institutionMembership.deleteMany({
        where: { id: { in: tracked.membershipIds } },
      }),
    );
  }

  if (tracked.trustedRecordIds.length > 0) {
    await withDbRetry(() =>
      prisma.trustedInstitutionStudent.deleteMany({
        where: { id: { in: tracked.trustedRecordIds } },
      }),
    );
  }

  if (tracked.profileIds.length > 0) {
    await withDbRetry(() =>
      prisma.userRole.deleteMany({
        where: { userProfileId: { in: tracked.profileIds } },
      }),
    );
    await withDbRetry(() =>
      prisma.userProfile.deleteMany({
        where: { id: { in: tracked.profileIds } },
      }),
    );
  }

  if (tracked.courseIds.length > 0) {
    await withDbRetry(() =>
      prisma.course.deleteMany({
        where: { id: { in: tracked.courseIds } },
      }),
    );
  }

  if (fs.existsSync(PHASE3_MANIFEST_PATH)) {
    fs.unlinkSync(PHASE3_MANIFEST_PATH);
  }
}

async function main(): Promise<void> {
  loadIsolatedTestEnv();
  const connectionString = process.env.DATABASE_URL?.trim();
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  const password = process.env.E2E_TEST_ACCOUNT_PASSWORD?.trim();
  const apiBase = 'http://localhost:4001';

  assert.ok(connectionString, 'DATABASE_URL must be set');
  assert.ok(supabaseUrl, 'SUPABASE_URL must be set');
  assert.ok(anonKey, 'SUPABASE_ANON_KEY must be set');
  assert.ok(password, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  const verified = assertIsolatedEnvironmentConsistency(process.env);
  const baselinePath = path.resolve(
    process.cwd(),
    '.tmp',
    'test-fixtures-manifest.json',
  );
  const baseline = JSON.parse(
    fs.readFileSync(baselinePath, 'utf-8'),
  ) as BaselineManifest;
  assertSafeFixtureManifestTarget(baseline.projectRef, verified.projectRef);
  const byKey = Object.fromEntries(baseline.accounts.map((a) => [a.key, a]));

  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: 1,
      connectionTimeoutMillis: 30_000,
      idleTimeoutMillis: 10_000,
    }),
  });

  const tracked: Phase3Manifest = {
    projectRef: verified.projectRef ?? '',
    createdAt: new Date().toISOString(),
    profileIds: [],
    membershipIds: [],
    trustedRecordIds: [],
    courseIds: [],
  };

  try {
    if (fs.existsSync(PHASE3_MANIFEST_PATH)) {
      const leftover = JSON.parse(
        fs.readFileSync(PHASE3_MANIFEST_PATH, 'utf-8'),
      ) as Phase3Manifest;
      await cleanupPhase3Records(prisma, leftover);
      if (process.argv.includes('--cleanup-only')) {
        return;
      }
    }

    // Safety Preflight: verify 21 migrations and 6 baseline accounts
    const migCount = await prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
      'SELECT count(*)::int AS cnt FROM _prisma_migrations WHERE finished_at IS NOT NULL',
    );
    assert.equal(migCount[0]?.cnt, 21, 'All 21 migrations must be applied');

    const baseProfiles = await prisma.userProfile.findMany({
      where: { id: { in: baseline.accounts.map((a) => a.profileId) } },
      include: { institutionMembership: true },
    });
    assert.equal(baseProfiles.length, 6, 'All 6 baseline accounts must exist');
    for (const p of baseProfiles) {
      assert.equal(p.isActive, true, `${p.email} must be active`);
    }
    console.log('PASS: Safety preflight (21 migrations + 6 baseline accounts)');

    const adminToken = await getAccessToken(
      supabaseUrl,
      anonKey,
      byKey['admin-a'].email,
      password,
    );
    const studentToken = await getAccessToken(
      supabaseUrl,
      anonKey,
      byKey['internal-a'].email,
      password,
    );

    // Create dedicated Phase 3 dummy student profiles & memberships
    const studentRole = await prisma.role.findUniqueOrThrow({
      where: { name: 'STUDENT' },
    });
    const suffix = Date.now();

    const p3InternalProfile = await prisma.userProfile.create({
      data: {
        authUserId: crypto.randomUUID(),
        email: `phase3.internal.${suffix}@example.com`,
        displayName: 'Phase 3 Internal Dummy',
        isActive: true,
        userRoles: { create: { roleId: studentRole.id } },
        institutionMembership: {
          create: {
            studentCategory: StudentCategory.EXTERNAL,
            paymentStatus: StudentPaymentStatus.PENDING,
          },
        },
      },
      include: { institutionMembership: true },
    });
    tracked.profileIds.push(p3InternalProfile.id);
    if (p3InternalProfile.institutionMembership) {
      tracked.membershipIds.push(p3InternalProfile.institutionMembership.id);
    }

    const p3ExternalProfile = await prisma.userProfile.create({
      data: {
        authUserId: crypto.randomUUID(),
        email: `phase3.external.${suffix}@example.com`,
        displayName: 'Phase 3 External Dummy',
        isActive: true,
        userRoles: { create: { roleId: studentRole.id } },
        institutionMembership: {
          create: {
            studentCategory: StudentCategory.EXTERNAL,
            paymentStatus: StudentPaymentStatus.PENDING,
          },
        },
      },
      include: { institutionMembership: true },
    });
    tracked.profileIds.push(p3ExternalProfile.id);
    if (p3ExternalProfile.institutionMembership) {
      tracked.membershipIds.push(p3ExternalProfile.institutionMembership.id);
    }

    fs.writeFileSync(PHASE3_MANIFEST_PATH, JSON.stringify(tracked, null, 2));

    // Section 5: Admin Dashboard counts match DB
    {
      const ov = await apiReq(apiBase, 'GET', '/api/admin/overview', adminToken);
      assert.equal(ov.status, 200);
      const metrics = ov.body.metrics as Record<string, number>;
      const dbStudentCount = await prisma.userProfile.count({
        where: {
          userRoles: {
            some: { role: { name: 'STUDENT' } },
            none: { role: { name: { in: ['ADMIN', 'SUPERADMIN'] } } },
          },
        },
      });
      assert.equal(metrics.users, dbStudentCount);
      assert.ok(metrics.courses >= 1);
      assert.ok(metrics.subjects >= 3);
      console.log('PASS: Section 5 Dashboard metrics match DB');
    }

    // Section 7: Internal Student & Trusted Roster CRUD + promotion/downgrade
    {
      const createRes = await apiReq(
        apiBase,
        'POST',
        '/api/admin/internal-students',
        adminToken,
        {
          fullName: 'Phase 3 Internal Dummy',
          email: p3InternalProfile.email,
        },
      );
      assert.equal(createRes.status, 201);
      const rosterId = String(createRes.body.id);
      tracked.trustedRecordIds.push(rosterId);
      fs.writeFileSync(PHASE3_MANIFEST_PATH, JSON.stringify(tracked, null, 2));
      assert.match(String(createRes.body.studentId), /^ISAI\d{4,}$/);

      // Duplicate email rejected
      const dupRes = await apiReq(
        apiBase,
        'POST',
        '/api/admin/internal-students',
        adminToken,
        {
          fullName: 'Duplicate Dummy',
          email: p3InternalProfile.email,
        },
      );
      assert.equal(dupRes.status, 400);

      // Search & pagination
      const listRes = await apiReq(
        apiBase,
        'GET',
        `/api/admin/internal-students?query=${encodeURIComponent(p3InternalProfile.email!)}&page=1&limit=10`,
        adminToken,
      );
      assert.equal(listRes.status, 200);
      assert.equal((listRes.body.items as unknown[]).length, 1);

      // Update fullName + deactivate -> downgrades linked membership
      const patchRes = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/internal-students/${rosterId}`,
        adminToken,
        { fullName: 'Phase 3 Internal Updated', isActive: false },
      );
      assert.equal(patchRes.status, 200);

      const downgraded = await prisma.institutionMembership.findUniqueOrThrow({
        where: { id: p3InternalProfile.institutionMembership!.id },
      });
      assert.equal(downgraded.studentCategory, 'EXTERNAL');
      assert.equal(downgraded.status, 'PENDING');
      assert.match(downgraded.studentId, /^ISAE\d{4,}$/);

      // Delete roster record
      const delRes = await apiReq(
        apiBase,
        'DELETE',
        `/api/admin/internal-students/${rosterId}`,
        adminToken,
      );
      assert.equal(delRes.status, 200);
      tracked.trustedRecordIds = tracked.trustedRecordIds.filter(
        (id) => id !== rosterId,
      );

      // Student unauthorized
      const unauthRes = await apiReq(
        apiBase,
        'POST',
        '/api/admin/internal-students',
        studentToken,
        { fullName: 'Blocked', email: 'blocked@example.com' },
      );
      assert.equal(unauthRes.status, 403);
      console.log('PASS: Section 7 Internal Student & Trusted Roster workflows');
    }

    // Section 8: External Student Management
    {
      const extMemId = p3ExternalProfile.institutionMembership!.id;
      const pendingList = await apiReq(
        apiBase,
        'GET',
        '/api/admin/memberships?status=PENDING',
        adminToken,
      );
      assert.equal(pendingList.status, 200);

      // Verify -> Reject -> 409 on same status
      const verifyRes = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/memberships/${extMemId}/verification`,
        adminToken,
        { status: 'VERIFIED', reason: 'Phase 3 verification check' },
      );
      assert.equal(verifyRes.status, 200);

      const sameStatusRes = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/memberships/${extMemId}/verification`,
        adminToken,
        { status: 'VERIFIED', reason: 'Duplicate decision' },
      );
      assert.equal(sameStatusRes.status, 409);

      // Paid access assignment
      const futureIso = new Date(Date.now() + 7 * 86400_000).toISOString();
      const paidRes = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/memberships/${extMemId}/access`,
        adminToken,
        {
          studentCategory: 'EXTERNAL',
          paymentStatus: 'PAID',
          paidAccessUntil: futureIso,
          reason: 'Phase 3 paid access grant',
        },
      );
      assert.equal(paidRes.status, 200);

      // Invalid paymentStatus NOT_REQUIRED for EXTERNAL -> 400
      const invalidPay = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/memberships/${extMemId}/access`,
        adminToken,
        {
          studentCategory: 'EXTERNAL',
          paymentStatus: 'NOT_REQUIRED',
          reason: 'Invalid external payment status',
        },
      );
      assert.equal(invalidPay.status, 400);

      // Convert external -> internal
      const convRes = await apiReq(
        apiBase,
        'POST',
        `/api/admin/memberships/${extMemId}/convert-to-internal`,
        adminToken,
        { reason: 'Phase 3 conversion test' },
      );
      assert.equal(convRes.status, 201);
      assert.match(String(convRes.body.studentId), /^ISAI\d{4,}$/);
      console.log('PASS: Section 8 External Student Management workflows');
    }

    // Section 9: Academic Management (Courses)
    {
      const catRes = await apiReq(apiBase, 'GET', '/api/admin/catalog', adminToken);
      assert.equal(catRes.status, 200);
      const courses = catRes.body as unknown as Array<{ code: string }>;
      assert.ok(courses.some((c) => c.code === 'NEET'));

      const code = `P3_COURSE_${suffix}`;
      const createCourse = await apiReq(
        apiBase,
        'POST',
        '/api/admin/courses',
        adminToken,
        { code, title: 'Phase 3 Dummy Course', description: 'Temp test course' },
      );
      assert.equal(createCourse.status, 201);
      const courseId = String(createCourse.body.id);
      tracked.courseIds.push(courseId);
      fs.writeFileSync(PHASE3_MANIFEST_PATH, JSON.stringify(tracked, null, 2));

      // Duplicate course code -> 409 ConflictException (regression fix)
      const dupCourse = await apiReq(
        apiBase,
        'POST',
        '/api/admin/courses',
        adminToken,
        { code, title: 'Duplicate Course' },
      );
      assert.equal(dupCourse.status, 409);

      const updateCourse = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/courses/${courseId}`,
        adminToken,
        { title: 'Phase 3 Updated Course', isActive: false },
      );
      assert.equal(updateCourse.status, 200);
      console.log('PASS: Section 9 Academic Courses CRUD + 409 conflict');
    }

    // Section 10: User Management & Permissions
    {
      const usersRes = await apiReq(
        apiBase,
        'GET',
        `/api/admin/users?query=${encodeURIComponent(p3ExternalProfile.email!)}&page=1&limit=10`,
        adminToken,
      );
      assert.equal(usersRes.status, 200);
      assert.equal((usersRes.body.items as unknown[]).length, 1);

      const disableRes = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/users/${p3ExternalProfile.id}/status`,
        adminToken,
        { isActive: false },
      );
      assert.equal(disableRes.status, 200);

      const blockAdminB = await apiReq(
        apiBase,
        'PATCH',
        `/api/admin/users/${byKey['admin-b'].profileId}/status`,
        adminToken,
        { isActive: false },
      );
      assert.equal(blockAdminB.status, 403);
      console.log('PASS: Section 10 User Management & Permissions');
    }

    // Section 11: Audit Logs
    {
      const logsRes = await apiReq(
        apiBase,
        'GET',
        '/api/admin/audit-logs?module=COURSES&action=CREATE&page=1&limit=25',
        adminToken,
      );
      assert.equal(logsRes.status, 200);
      const items = logsRes.body.items as Array<{ id: string; actorEmail?: string }>;
      assert.ok(items.length >= 1);

      const detailRes = await apiReq(
        apiBase,
        'GET',
        `/api/admin/audit-logs/${items[0].id}`,
        adminToken,
      );
      assert.equal(detailRes.status, 200);

      const exportRes = await apiReq(
        apiBase,
        'GET',
        '/api/admin/audit-logs/export?module=COURSES',
        adminToken,
      );
      assert.equal(exportRes.status, 200);
      assert.ok(exportRes.text.includes('Action'));
      assert.equal(exportRes.text.includes(password), false);

      const studentAudit = await apiReq(
        apiBase,
        'GET',
        '/api/admin/audit-logs',
        studentToken,
      );
      assert.equal(studentAudit.status, 403);
      console.log('PASS: Section 11 Audit Logs & CSV Export');
    }

    // Section 12: Admin Settings & Roles
    {
      const getSettings = await apiReq(
        apiBase,
        'GET',
        '/api/admin/settings',
        adminToken,
      );
      assert.equal(getSettings.status, 200);

      const patchSettingsAdmin = await apiReq(
        apiBase,
        'PATCH',
        '/api/admin/settings',
        adminToken,
        {},
      );
      assert.equal(patchSettingsAdmin.status, 403);

      const getRoles = await apiReq(apiBase, 'GET', '/api/admin/roles', adminToken);
      assert.equal(getRoles.status, 200);

      const createRoleAdmin = await apiReq(
        apiBase,
        'POST',
        '/api/admin/roles',
        adminToken,
        { name: 'TEMP_ROLE', permissions: [] },
      );
      assert.equal(createRoleAdmin.status, 403);
      console.log('PASS: Section 12 Settings & Roles RBAC');
    }
  } finally {
    await cleanupPhase3Records(prisma, tracked);
    await prisma.$disconnect();
  }
  console.log('PASS: Phase 3 backend & DB fixture cleanup complete');
}

void main();
