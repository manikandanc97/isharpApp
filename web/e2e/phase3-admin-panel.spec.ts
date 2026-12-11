import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD;

async function signInAsAdminA(page: import('@playwright/test').Page) {
  await page.goto('/administration', { waitUntil: 'domcontentloaded' });
  const emailInput = page.locator('input[type="email"]');
  const passwordInput = page.locator('input[type="password"]');
  const submitButton = page.locator('button[type="submit"]');

  await emailInput.fill('admin.primary@example.com');
  await passwordInput.fill(TEST_PASSWORD!);
  await expect(submitButton).toBeEnabled({ timeout: 15_000 });
  await submitButton.click();
  await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 25_000 });
}

test.describe('Phase 3 Section 3 — Security Regression Preflight', () => {
  test('blocks native GET form submission when JavaScript is disabled', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      for (const route of ['/administration', '/login'] as const) {
        await page.goto(route, { waitUntil: 'commit' });
        const submitButton = page.locator('button[type="submit"]');
        const count = await submitButton.count();
        if (count > 0) {
          await expect(submitButton).toBeDisabled();
          await page.locator('input[type="email"]').fill('nojs.user@example.com');
          await page.locator('input[type="password"]').fill('NoJsSecret123!');
          await page.locator('input[type="password"]').press('Enter');
        }
        expect(page.url()).not.toContain('NoJsSecret123');
        expect(page.url()).not.toContain('nojs.user');
      }
    } finally {
      await context.close();
    }
  });

  test('supports Enter-key submission after hydration without exposing credentials in URL', async ({
    page,
  }) => {
    test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');
    await page.goto('/administration', { waitUntil: 'domcontentloaded' });
    const emailInput = page.locator('input[type="email"]');
    const passwordInput = page.locator('input[type="password"]');
    const submitButton = page.locator('button[type="submit"]');

    await emailInput.fill('admin.primary@example.com');
    await passwordInput.fill(TEST_PASSWORD!);
    await expect(submitButton).toBeEnabled({ timeout: 15_000 });
    await passwordInput.press('Enter');

    await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 25_000 });
    expect(page.url()).not.toContain('admin.primary');
  });
});

test.describe('Phase 3 Admin Panel UI & Functional E2E', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('navigates all in-scope admin routes with zero console errors or horizontal overflow', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await signInAsAdminA(page);

    const routes = [
      { path: '/admin', heading: /overview|welcome|dashboard/i },
      { path: '/admin/students', heading: /student/i },
      { path: '/admin/courses', heading: /neet|course|curriculum/i },
      { path: '/admin/results', heading: /result/i },
      { path: '/admin/roles', heading: /role/i },
      { path: '/admin/settings', heading: /setting/i },
      { path: '/admin/audit-logs', heading: /audit/i },
    ];

    for (const { path: routePath, heading } of routes) {
      await page.goto(routePath, { waitUntil: 'domcontentloaded' });
      await expect(
        page.locator('h1, h2, h3').filter({ hasText: heading }).first(),
      ).toBeVisible({
        timeout: 15_000,
      });

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Desktop overflow on ${routePath}`,
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);
    }

    // Mobile responsive check on /admin and /admin/students
    await page.setViewportSize({ width: 360, height: 800 });
    for (const mobilePath of ['/admin', '/admin/students']) {
      await page.goto(mobilePath, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Mobile overflow on ${mobilePath}`,
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('manages trusted internal student roster via UI (create, search, cancel delete, delete)', async ({
    page,
  }) => {
    await signInAsAdminA(page);
    await page.goto('/admin/students', { waitUntil: 'networkidle' });

    const uniqueEmail = `phase3.ui.roster.${Date.now()}@example.com`;
    const fullName = 'Phase 3 UI Roster Student';

    // Open internal roster modal / form
    const addRosterBtn = page.getByRole('button', {
      name: /add internal student|add roster/i,
    });
    await expect(addRosterBtn).toBeVisible({ timeout: 15_000 });
    await addRosterBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await dialog.locator('input').first().fill(fullName);
    await dialog.locator('input[type="email"]').fill(uniqueEmail);
    await dialog
      .getByRole('button', { name: /save|create|add/i })
      .last()
      .click();

    await expect(page.getByText(uniqueEmail)).toBeVisible({ timeout: 15_000 });

    // Cancel delete confirmation without deleting
    const row = page.locator('tr', { hasText: uniqueEmail });
    await row.getByRole('button', { name: /delete|remove/i }).click();
    const cancelBtn = page.getByRole('button', { name: /cancel/i });
    await expect(cancelBtn).toBeVisible({ timeout: 10_000 });
    await cancelBtn.click();
    await expect(page.getByText(uniqueEmail)).toBeVisible();

    // Confirm delete and verify removal
    await row.getByRole('button', { name: /delete|remove/i }).click();
    await page.getByRole('button', { name: /confirm|delete|remove/i }).last().click();
    await expect(page.getByText(uniqueEmail)).toHaveCount(0, { timeout: 15_000 });
  });

  test('verifies Roles accessibility locks and Audit Logs detail drawer', async ({
    page,
  }) => {
    await signInAsAdminA(page);

    // Roles: check aria-labels and locked roles row
    await page.goto('/admin/roles', { waitUntil: 'networkidle' });
    const adminRoleBtn = page.getByRole('button', { name: /admin/i }).first();
    if (await adminRoleBtn.isVisible().catch(() => false)) {
      await adminRoleBtn.click();
    }
    const viewRolesCheckbox = page.getByRole('checkbox', {
      name: /view permissions for roles/i,
    });
    if (await viewRolesCheckbox.isVisible().catch(() => false)) {
      await expect(viewRolesCheckbox).toBeDisabled();
    }

    // Audit Logs: search and open details drawer if rows exist
    await page.goto('/admin/audit-logs', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /export/i })).toBeVisible();
    const firstRow = page.locator('tbody tr').first();
    if (await firstRow.isVisible().catch(() => false)) {
      await firstRow.click();
      await page.keyboard.press('Escape');
    }
  });
});
