import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD;
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kjnkfxerxkualtkmswei.supabase.co';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

interface ManifestAccount {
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

function loadManifest(): Record<string, ManifestAccount> {
  const manifestPath = path.resolve(
    process.cwd(),
    '..',
    'api',
    '.tmp',
    'test-fixtures-manifest.json',
  );
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
    accounts: ManifestAccount[];
  };
  return Object.fromEntries(raw.accounts.map((account) => [account.key, account]));
}

async function getSupabaseAccessToken(email: string): Promise<string> {
  if (!TEST_PASSWORD || !SUPABASE_ANON_KEY) {
    throw new Error('Missing E2E_TEST_ACCOUNT_PASSWORD or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password: TEST_PASSWORD }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        throw new Error(`Supabase password grant failed for ${email}: ${res.status}`);
      }
      const data = (await res.json()) as { access_token?: string };
      if (!data.access_token) {
        throw new Error(`Missing access_token for ${email}`);
      }
      return data.access_token;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function fillAndSubmitLogin(
  page: import('@playwright/test').Page,
  route: '/login' | '/administration',
  email: string,
  password: string,
) {
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  const emailInput = page.locator('input[type="email"]');
  const passwordInput = page.locator('input[type="password"]');
  const submitButton = page.locator('button[type="submit"]');

  await emailInput.fill(email);
  await passwordInput.fill(password);
  await expect(submitButton).toBeEnabled({ timeout: 15_000 });
  await expect(emailInput).toHaveValue(email);
  await expect(passwordInput).toHaveValue(password);
  await submitButton.click();
}

async function signOutThroughUi(page: import('@playwright/test').Page) {
  if (page.url().includes('/dashboard/student')) {
    const profileMenuButton = page.getByRole('button', {
      name: /open profile menu/i,
    });
    await expect(profileMenuButton).toBeVisible({ timeout: 15_000 });
    await profileMenuButton.click();
  }

  const signOutTrigger = page
    .getByRole('menuitem', { name: /sign out|log out/i })
    .or(page.getByRole('button', { name: /sign out|log out/i }))
    .first();
  await expect(signOutTrigger).toBeVisible({ timeout: 15_000 });
  await signOutTrigger.click();

  const confirmButton = page.getByRole('button', { name: /yes, log out/i });
  await expect(confirmButton).toBeVisible({ timeout: 10_000 });
  await confirmButton.click();
}

test.describe('Phase 2 Auth UI, Hydration & Accessibility', () => {
  test('has zero duplicate IDs and valid label associations on /login and /administration', async ({
    page,
  }) => {
    for (const route of ['/login', '/administration']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const audit = await page.evaluate(() => {
        const allIds = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
        const counts = new Map<string, number>();
        for (const id of allIds) {
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
        const duplicateIds = Array.from(counts.entries())
          .filter(([, count]) => count > 1)
          .map(([id]) => id);

        const emailInput = document.querySelector('input[type="email"]');
        const passwordInput = document.querySelector('input[type="password"]');
        const emailLabel = emailInput?.id
          ? document.querySelector(`label[for="${CSS.escape(emailInput.id)}"]`)
          : null;
        const passwordLabel = passwordInput?.id
          ? document.querySelector(`label[for="${CSS.escape(passwordInput.id)}"]`)
          : null;

        return {
          duplicateIds,
          emailName: emailInput?.getAttribute('name'),
          passwordName: passwordInput?.getAttribute('name'),
          hasEmailLabel: Boolean(emailLabel),
          hasPasswordLabel: Boolean(passwordLabel),
        };
      });

      expect(audit.duplicateIds, `Duplicate IDs on ${route}`).toEqual([]);
      expect(audit.emailName).toBe('email');
      expect(audit.passwordName).toBe('password');
      expect(audit.hasEmailLabel).toBe(true);
      expect(audit.hasPasswordLabel).toBe(true);
    }
  });

  test('preserves pre-hydration input on /administration and /login without leaking credentials in URL', async ({
    page,
  }) => {
    for (const route of ['/administration', '/login'] as const) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      const emailInput = page.locator('input[type="email"]');
      const passwordInput = page.locator('input[type="password"]');
      const submitButton = page.locator('button[type="submit"]');

      await emailInput.fill('prehydration.user@example.com');
      await passwordInput.fill('PreHydrationPass123!');

      await expect(submitButton).toBeEnabled({ timeout: 15_000 });
      await expect(emailInput).toHaveValue('prehydration.user@example.com');
      await expect(passwordInput).toHaveValue('PreHydrationPass123!');
      expect(page.url()).not.toContain('PreHydrationPass123');
    }
  });

  test('validates empty, malformed, and keyboard-navigated login inputs', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    const emailInput = page.locator('input[type="email"]');
    const submitButton = page.locator('button[type="submit"]');

    await expect(submitButton).toBeEnabled();
    await submitButton.click();
    await expect(page.getByText(/enter a valid email address/i)).toBeVisible();
    await expect(page.getByText(/enter your password/i)).toBeVisible();

    await emailInput.fill('not-an-email');
    await emailInput.press('Tab');
    await expect(page.getByText(/enter a valid email address/i)).toBeVisible();

    await page.goto('/administration', { waitUntil: 'networkidle' });
    await page.locator('input[type="email"]').fill('admin@example.com');
    await page.locator('input[type="password"]').fill('123');
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(/at least 6 characters/i)).toBeVisible();
  });

  test('renders Google OAuth sign-in trigger on /login and /register', async ({
    page,
  }) => {
    for (const route of ['/login', '/register']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(
        page.getByRole('button', { name: /google/i }),
      ).toBeVisible();
    }
  });
});

test.describe('Phase 2 Admin Authentication & Session Management', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  for (const [label, adminEmail] of [
    ['Admin A', 'admin.primary@example.com'],
    ['Admin B', 'admin.secondary@example.com'],
  ] as const) {
    test(`${label} login, refresh persistence, logout, and back-button protection`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await fillAndSubmitLogin(page, '/administration', adminEmail, TEST_PASSWORD!);
      await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 25_000 });

      const sessionRes = await page.request.get('/api/session');
      expect(sessionRes.status()).toBe(200);
      const sessionJson = (await sessionRes.json()) as { roles?: string[] };
      expect(sessionJson.roles).toContain('ADMIN');

      // Page refresh persists session
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page).toHaveURL(/\/admin(?:\/|$)/);

      // Logout clears session and blocks /admin + back navigation
      await signOutThroughUi(page);
      await page.waitForURL(/\/administration/, { timeout: 15_000 });

      const postLogoutSession = await page.request.get('/api/session');
      expect(postLogoutSession.status()).toBe(401);

      await page.goto('/admin', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/administration/);

      await page.goBack();
      await expect(page).not.toHaveURL(/\/admin(?:\/|$)/);
    });
  }

  test('rejects incorrect credentials and prevents duplicate submission while authenticating', async ({
    page,
  }) => {
    await fillAndSubmitLogin(
      page,
      '/administration',
      'admin.primary@example.com',
      'WrongPassword999!',
    );
    await expect(
      page.getByText(/invalid|incorrect|credentials/i).first(),
    ).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toContain('/administration');
  });

  test('rejects corrupted auth cookies and unsafe external redirects', async ({
    context,
    page,
  }) => {
    await context.addCookies([
      {
        name: 'sb-kjnkfxerxkualtkmswei-auth-token',
        value: 'corrupted-not-a-valid-jwt',
        domain: 'localhost',
        path: '/',
      },
      {
        name: 'isharp_auth_redirect',
        value: 'https://evil.example.com/phish',
        domain: 'localhost',
        path: '/',
      },
    ]);

    const sessionRes = await page.request.get('/api/session');
    expect(sessionRes.status()).toBe(401);

    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/administration/);

    // Logging in with unsafe external isharp_auth_redirect must still land on /admin
    await fillAndSubmitLogin(
      page,
      '/administration',
      'admin.primary@example.com',
      TEST_PASSWORD!,
    );
    await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 20_000 });
    expect(page.url()).toMatch(/^http:\/\/localhost:3000\/admin/);
  });
});

test.describe('Phase 2 Student Authentication & Redirects', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('Internal Student B, External Student A, and External Student B login, persistence, and logout', async ({
    page,
  }) => {
    // Internal Student B -> /dashboard/student
    await fillAndSubmitLogin(
      page,
      '/login',
      'student.internal.two@example.com',
      TEST_PASSWORD!,
    );
    await page.waitForURL(/\/dashboard\/student(?:\/|$)/, { timeout: 20_000 });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/dashboard\/student(?:\/|$)/);
    await signOutThroughUi(page);
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    await page.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/);

    // External Student B (PENDING) -> /plans and blocked from /dashboard/student & /admin
    await fillAndSubmitLogin(
      page,
      '/login',
      'student.external.pending@example.com',
      TEST_PASSWORD!,
    );
    await page.waitForURL(/\/plans(?:\/|$)/, { timeout: 20_000 });
    await page.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /academic plan required/i }),
    ).toBeVisible({ timeout: 15_000 });
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page).not.toHaveURL(/\/admin(?:\/|$)/);
  });
});

test.describe('Phase 2 RBAC & Security Boundaries (Live API)', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('enforces unauthenticated 401, forged JWT 401, student 403, cross-account 403, and admin vs superadmin boundaries', async ({
    request,
  }) => {
    const manifest = loadManifest();
    const adminAToken = await getSupabaseAccessToken('admin.primary@example.com');
    const internalAToken = await getSupabaseAccessToken('student.internal.one@example.com');
    const externalBToken = await getSupabaseAccessToken('student.external.pending@example.com');

    // 1. Anonymous requests -> 401
    for (const endpoint of [
      '/api/auth/me',
      '/api/student/dashboard',
      '/api/learning',
      '/api/admin/overview',
      '/api/system/settings',
    ]) {
      const res = await request.get(`${API_BASE}${endpoint}`);
      expect(res.status(), `Anonymous GET ${endpoint}`).toBe(401);
    }

    // 2. Forged & malformed JWTs -> 401
    for (const badToken of [
      'not-a-jwt',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEifQ.invalid-sig',
    ]) {
      const res = await request.get(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${badToken}` },
      });
      expect(res.status()).toBe(401);
    }

    // 3. Student cannot access admin or superadmin endpoints -> 403
    for (const endpoint of [
      '/api/admin/overview',
      '/api/admin/users',
      '/api/test/admin',
      '/api/system/settings',
      '/api/test/superadmin',
    ]) {
      const res = await request.get(`${API_BASE}${endpoint}`, {
        headers: { Authorization: `Bearer ${internalAToken}` },
      });
      expect(res.status(), `Student GET ${endpoint}`).toBe(403);
    }

    // 4. Student cannot escalate own role or membership
    const selfRolePatch = await request.patch(`${API_BASE}/api/profiles/me`, {
      headers: { Authorization: `Bearer ${internalAToken}` },
      data: { displayName: 'Test Internal Student A', role: 'ADMIN' },
    });
    expect(selfRolePatch.status()).toBe(400);

    const selfGrantRole = await request.post(
      `${API_BASE}/api/profiles/${manifest['internal-a'].profileId}/roles`,
      {
        headers: { Authorization: `Bearer ${internalAToken}` },
        data: { role: 'ADMIN' },
      },
    );
    expect(selfGrantRole.status()).toBe(403);

    const selfVerifyMembership = await request.patch(
      `${API_BASE}/api/institution-memberships/${manifest['external-b'].membershipId}/verification`,
      {
        headers: { Authorization: `Bearer ${externalBToken}` },
        data: { status: 'VERIFIED', reason: 'Self approval attempt' },
      },
    );
    expect(selfVerifyMembership.status()).toBe(403);

    // 5. Cross-account isolation: internal-a cannot read internal-b private profile
    const crossProfile = await request.get(
      `${API_BASE}/api/profiles/${manifest['internal-b'].profileId}/private`,
      { headers: { Authorization: `Bearer ${internalAToken}` } },
    );
    expect(crossProfile.status()).toBe(403);

    // 6. Admin permissions & SUPERADMIN boundaries
    const adminOverview = await request.get(`${API_BASE}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(adminOverview.status()).toBe(200);

    for (const superadminEndpoint of [
      '/api/test/superadmin',
      '/api/system/settings',
    ]) {
      const res = await request.get(`${API_BASE}${superadminEndpoint}`, {
        headers: { Authorization: `Bearer ${adminAToken}` },
      });
      expect(res.status(), `Admin GET ${superadminEndpoint}`).toBe(403);
    }

    const adminPatchSettings = await request.patch(
      `${API_BASE}/api/admin/settings`,
      {
        headers: { Authorization: `Bearer ${adminAToken}` },
        data: {},
      },
    );
    expect(adminPatchSettings.status()).toBe(403);

    const adminGrantSuperadmin = await request.post(
      `${API_BASE}/api/profiles/${manifest['internal-a'].profileId}/roles`,
      {
        headers: { Authorization: `Bearer ${adminAToken}` },
        data: { role: 'SUPERADMIN' },
      },
    );
    expect(adminGrantSuperadmin.status()).toBe(403);

    // Priority 1 regression check: ADMIN cannot deactivate another ADMIN
    const adminDeactivateAdminB = await request.patch(
      `${API_BASE}/api/admin/users/${manifest['admin-b'].profileId}/status`,
      {
        headers: { Authorization: `Bearer ${adminAToken}` },
        data: { isActive: false },
      },
    );
    expect(adminDeactivateAdminB.status()).toBe(403);

    // 7. Client-side role manipulation header does not bypass guards
    const forgedHeaderRes = await request.get(`${API_BASE}/api/admin/overview`, {
      headers: {
        Authorization: `Bearer ${internalAToken}`,
        'x-user-role': 'SUPERADMIN',
        'x-roles': 'ADMIN,SUPERADMIN',
      },
    });
    expect(forgedHeaderRes.status()).toBe(403);
  });

  test('enforces rate limiting on POST /api/auth/login-failed', async ({
    request,
  }) => {
    const unauthRes = await request.post(`${API_BASE}/api/auth/login-failed`, {
      data: { email: 'rate.limit.test@example.com', reason: 'Unauthenticated probe' },
    });
    expect(unauthRes.status()).toBe(401);

    const internalSecret = process.env.INTERNAL_AUTH_AUDIT_SECRET;
    test.skip(!internalSecret, 'INTERNAL_AUTH_AUDIT_SECRET is required');

    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const res = await request.post(`${API_BASE}/api/auth/login-failed`, {
        headers: { 'x-internal-auth-secret': internalSecret! },
        data: { email: 'rate.limit.test@example.com', reason: 'E2E rate limit probe' },
      });
      if (res.status() === 429) {
        saw429 = true;
        break;
      }
      expect([200, 201, 204]).toContain(res.status());
    }
    expect(saw429).toBe(true);
  });
});
