import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD;

test.describe('Phase 1.4 Authentication Smoke Tests', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set in web/.env.test.local');

  test('Admin A signs in at /administration and lands on /admin', async ({ page }) => {
    await page.goto('/administration', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill('admin.primary@example.com');
    await page.locator('input[type="password"]').fill(TEST_PASSWORD!);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 20_000 });
    expect(page.url()).toMatch(/http:\/\/localhost:3000\/admin/);
  });

  test('Internal Student A signs in at /login and lands on /dashboard/student', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]:visible').fill('student.internal.one@example.com');
    await page.locator('input[type="password"]:visible').fill(TEST_PASSWORD!);
    await page.locator('button[type="submit"]:visible').click();

    await page.waitForURL(/\/dashboard\/student(?:\/|$)/, { timeout: 20_000 });
    expect(page.url()).toMatch(/^http:\/\/localhost:3000\/dashboard\/student/);
  });

  test('External Student A (VERIFIED, PAID) signs in at /login and lands on /dashboard/student', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]:visible').fill('student.external.paid@example.com');
    await page.locator('input[type="password"]:visible').fill(TEST_PASSWORD!);
    await page.locator('button[type="submit"]:visible').click();

    await page.waitForURL(/\/dashboard\/student(?:\/|$)/, { timeout: 20_000 });
    expect(page.url()).toMatch(/^http:\/\/localhost:3000\/dashboard\/student/);
  });

  test('External Student B (PENDING, unpaid) is blocked from /admin and lands on /plans', async ({
    page,
  }) => {
    await page.goto('/administration', { waitUntil: 'networkidle' });
    const adminEmail = page.locator('input[type="email"]:visible');
    await adminEmail.fill('student.external.pending@example.com');
    await expect(adminEmail).toHaveValue('student.external.pending@example.com');
    await page.locator('input[type="password"]:visible').fill(TEST_PASSWORD!);
    await page.locator('button[type="submit"]:visible').click();

    await expect(
      page.getByText(/does not have administrator access/i),
    ).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toContain('/administration');

    await page.goto('/login', { waitUntil: 'networkidle' });
    const studentEmail = page.locator('input[type="email"]:visible');
    await studentEmail.fill('student.external.pending@example.com');
    await expect(studentEmail).toHaveValue('student.external.pending@example.com');
    await page.locator('input[type="password"]:visible').fill(TEST_PASSWORD!);
    await page.locator('button[type="submit"]:visible').click();

    await page.waitForURL(/\/plans(?:\/|$)/, { timeout: 20_000 });
    expect(page.url()).toMatch(/^http:\/\/localhost:3000\/plans/);
    const sessionRes = await page.request.get('/api/session');
    expect(sessionRes.status()).toBe(200);
    const sessionJson = (await sessionRes.json()) as {
      roles?: string[];
      studentAccess?: { category?: string; hasLearningAccess?: boolean } | null;
    };
    expect(sessionJson.roles).toContain('STUDENT');
    expect(sessionJson.studentAccess?.category).toBe('EXTERNAL');
    expect(sessionJson.studentAccess?.hasLearningAccess).toBe(false);
  });
});
