import type { Page } from '@playwright/test';
import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD || '';
const MOCK_OTP = '123456';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 900 },
] as const;

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow at ${contextLabel} (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function assertTablesWrappedOrFit(page: Page, contextLabel: string) {
  const badTables = await page.evaluate(() => {
    const tables = Array.from(document.querySelectorAll('table'));
    const issues: string[] = [];
    for (const table of tables) {
      const rect = table.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > window.innerWidth + 2) {
        let parent: HTMLElement | null = table.parentElement;
        let hasScrollWrapper = false;
        while (parent && parent !== document.body) {
          const style = window.getComputedStyle(parent);
          if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
            hasScrollWrapper = true;
            break;
          }
          parent = parent.parentElement;
        }
        if (!hasScrollWrapper) {
          issues.push(`Unwrapped wide table (${Math.round(rect.width)}px > ${window.innerWidth}px)`);
        }
      }
    }
    return issues;
  });
  expect(badTables, `Table overflow at ${contextLabel}`).toEqual([]);
}

async function assertDialogFitsViewport(page: Page, contextLabel: string) {
  const dialog = page.locator('[role="dialog"]').first();
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  const box = await dialog.boundingBox();
  const vp = page.viewportSize();
  expect(box, `Dialog bounding box missing at ${contextLabel}`).toBeTruthy();
  if (box && vp) {
    expect(
      box.width,
      `Dialog wider than viewport at ${contextLabel} (${box.width} > ${vp.width})`,
    ).toBeLessThanOrEqual(vp.width + 1);
    expect(
      box.x,
      `Dialog clipped on left at ${contextLabel} (x=${box.x})`,
    ).toBeGreaterThanOrEqual(-1);
    expect(
      box.x + box.width,
      `Dialog clipped on right at ${contextLabel} (${box.x + box.width} > ${vp.width})`,
    ).toBeLessThanOrEqual(vp.width + 1);
  }
}

async function signInAdmin(page: Page) {
  await page.goto('/administration', { waitUntil: 'domcontentloaded' });
  const res = await page.request.post('/api/auth/admin-login', {
    data: { email: 'admin.primary@example.com', password: TEST_PASSWORD },
  });
  expect(res.status()).toBe(200);
}

async function signInStudent(page: Page, email: string) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  const res = await page.request.post('/api/auth/login', {
    data: { email, password: TEST_PASSWORD },
  });
  expect(res.status()).toBe(200);
}

async function createNeetQuestion(
  adminPage: Page,
  params: {
    externalId: string;
    subjectCode: 'PHYSICS' | 'CHEMISTRY' | 'BIOLOGY';
    textEn: string;
    textTa: string;
    solutionEn: string;
  },
) {
  const res = await adminPage.request.post('/api/admin/questions', {
    data: {
      externalId: params.externalId,
      courseCode: 'NEET',
      subjectCode: params.subjectCode,
      type: 'SINGLE_CORRECT',
      language: 'BILINGUAL',
      difficulty: 'MEDIUM',
      textEn: params.textEn,
      textTa: params.textTa,
      solutionEn: params.solutionEn,
      solutionTa: `தீர்வு ${params.externalId}`,
      options: [
        { label: '1', textEn: `${params.externalId} Opt A`, textTa: 'விருப்பம் A', isCorrect: true },
        { label: '2', textEn: `${params.externalId} Opt B`, textTa: 'விருப்பம் B', isCorrect: false },
        { label: '3', textEn: `${params.externalId} Opt C`, textTa: 'விருப்பம் C', isCorrect: false },
        { label: '4', textEn: `${params.externalId} Opt D`, textTa: 'விருப்பம் D', isCorrect: false },
      ],
    },
  });
  expect([200, 201], await res.text()).toContain(res.status());
  return ((await res.json()) as { id: string }).id;
}

test.describe('Phase 12 — Responsive & UI Verification (360px, 768px, 1440px)', () => {
  test('Public pages & navigation at 360px, 768px, and 1440px', async ({ page }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const publicRoutes = ['/', '/login', '/register', '/administration', '/demo-test'];

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of publicRoutes) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(300);
        await assertNoHorizontalOverflow(page, `${route} @ ${vp.name}`);
      }

      // Check home header navigation at each viewport
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(250);
      if (vp.width < 768) {
        const menuBtn = page.locator('header button[aria-label*="menu" i], header button[aria-label*="navigation" i], header button').filter({ has: page.locator('svg') }).first();
        if (await menuBtn.isVisible()) {
          await menuBtn.click();
          await page.waitForTimeout(200);
          await assertNoHorizontalOverflow(page, `/ mobile-menu-open @ ${vp.name}`);
          // Close if toggleable
          if (await menuBtn.isVisible()) {
            await menuBtn.click().catch(() => undefined);
          }
        }
      } else {
        const loginLink = page.getByRole('link', { name: /Login|Sign In/i }).first();
        await expect(loginLink).toBeVisible();
      }
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Admin panel routes, mobile sidebar, tables, and modals at 360px, 768px, and 1440px', async ({
    page,
  }) => {
    test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');
    test.setTimeout(150_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await signInAdmin(page);

    const adminRoutes = [
      '/admin',
      '/admin/students',
      '/admin/courses',
      '/admin/question-bank',
      '/admin/test-series',
      '/admin/tests',
      '/admin/results',
      '/admin/roles',
      '/admin/settings',
      '/admin/audit-logs',
    ];

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of adminRoutes) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(350);
        await assertNoHorizontalOverflow(page, `${route} @ ${vp.name}`);
        await assertTablesWrappedOrFit(page, `${route} @ ${vp.name}`);
      }

      // Check mobile drawer navigation on 360px and 768px
      if (vp.width < 1024) {
        await page.goto('/admin', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
        const menuToggle = page.locator('header button[aria-label*="menu" i], header button[aria-label*="sidebar" i], header button').filter({ has: page.locator('svg') }).first();
        if (await menuToggle.isVisible()) {
          await menuToggle.click();
          await page.waitForTimeout(250);
          await assertNoHorizontalOverflow(page, `/admin sidebar-open @ ${vp.name}`);
          const studentsNav = page.getByRole('link', { name: /Students/i }).first();
          if (await studentsNav.isVisible()) {
            await studentsNav.click();
            await expect(page).toHaveURL(/\/admin\/students/, { timeout: 10_000 });
          }
        }
      }

      // Check Add Internal Student modal fits viewport on /admin/students
      await page.goto('/admin/students', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
      const addStudentBtn = page.getByRole('button', { name: /Add.*Student|New Student/i }).first();
      if (await addStudentBtn.isVisible()) {
        await addStudentBtn.click();
        await assertDialogFitsViewport(page, `/admin/students add-modal @ ${vp.name}`);
        await page.keyboard.press('Escape');
      }
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Student dashboard tabs & modals at 360px, 768px, and 1440px', async ({ page }) => {
    test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');
    test.setTimeout(120_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await signInStudent(page, 'student.internal.one@example.com');

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('tab', { name: /^DPP$/i }).first()).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(300);
      await assertNoHorizontalOverflow(page, `/dashboard/student overview @ ${vp.name}`);

      const tabs = page.getByRole('tab');
      const tabCount = await tabs.count();
      for (let i = 0; i < tabCount; i++) {
        const tab = tabs.nth(i);
        if (await tab.isVisible()) {
          await tab.click();
          await page.waitForTimeout(250);
          const tabLabel = (await tab.textContent())?.trim() || `tab-${i}`;
          await assertNoHorizontalOverflow(page, `/dashboard/student [${tabLabel}] @ ${vp.name}`);
          await assertTablesWrappedOrFit(page, `/dashboard/student [${tabLabel}] @ ${vp.name}`);
        }
      }

      // Check Profile dropdown menu -> My Academic Profile dialog
      const profileBtn = page.getByRole('button', { name: /Open profile menu|Profile/i }).first();
      if (await profileBtn.isVisible()) {
        await profileBtn.click();
        const myProfileItem = page.getByRole('menuitem', { name: /My Academic Profile/i }).first();
        if (await myProfileItem.isVisible()) {
          await myProfileItem.click();
          await assertDialogFitsViewport(page, `/dashboard/student profile-dialog @ ${vp.name}`);
          await page.keyboard.press('Escape');
        }
      }
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('CBT Exam, Exam Palette, Submit Modal & Results at 360px, 768px, and 1440px', async ({
    browser,
  }) => {
    test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');
    test.setTimeout(150_000);

    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    const runTag = `P12CBT-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    studentPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    studentPage.on('pageerror', (err) => pageErrors.push(err.message));

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentPage, 'student.internal.one@example.com');

      createdQuestionIds.push(
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-Q1`,
          subjectCode: 'PHYSICS',
          textEn: `${runTag} Physics Question 1`,
          textTa: `${runTag} இயற்பியல் 1`,
          solutionEn: `${runTag} Solution 1`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-Q2`,
          subjectCode: 'CHEMISTRY',
          textEn: `${runTag} Chemistry Question 2`,
          textTa: `${runTag} வேதியியல் 2`,
          solutionEn: `${runTag} Solution 2`,
        }),
      );

      const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
        data: { name: `${runTag} Cat`, isActive: true },
      });
      expect([200, 201]).toContain(catRes.status());
      createdCategoryId = ((await catRes.json()) as { id: string }).id;

      const testRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} Responsive CBT`,
          isActive: true,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 2,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          showResultsImmediately: true,
          questionIds: createdQuestionIds,
        },
      });
      expect([200, 201]).toContain(testRes.status());
      const testId = ((await testRes.json()) as { id: string }).id;
      createdTestIds.push(testId);

      const startRes = await studentPage.request.post(`/api/exam/tests/${testId}/start`);
      expect([200, 201]).toContain(startRes.status());
      const { attemptId } = (await startRes.json()) as { attemptId: string };

      for (const vp of VIEWPORTS) {
        await studentPage.setViewportSize({ width: vp.width, height: vp.height });
        await studentPage.goto(`/exam/${attemptId}`, { waitUntil: 'domcontentloaded' });
        await expect(studentPage.getByText('Question 1', { exact: true })).toBeVisible({ timeout: 15_000 });
        await studentPage.waitForTimeout(300);

        await assertNoHorizontalOverflow(studentPage, `/exam/${attemptId} @ ${vp.name}`);

        // Select any Opt A on Q1 (order may be randomized)
        const optA = studentPage.getByText(new RegExp(`${runTag}-Q[12] Opt A`)).first();
        await expect(optA).toBeVisible();
        await optA.click();

        // Verify footer touch controls fit within viewport and don't clip
        for (const btnName of [/Clear Response/i, /Mark for Review/i, /Previous/i, /Save & Next/i]) {
          const btn = studentPage.getByRole('button', { name: btnName }).first();
          await expect(btn).toBeVisible();
          const box = await btn.boundingBox();
          expect(box).toBeTruthy();
          if (box) {
            expect(box.height).toBeGreaterThanOrEqual(32);
            expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
          }
        }

        // Verify palette usability at this viewport (ProductionExamRunner uses sidebar at md >= 768px)
        if (vp.width < 768) {
          const paletteBtn = studentPage.locator('button[title="Question Palette"]').first();
          await expect(paletteBtn).toBeVisible();
          await paletteBtn.click();
          await assertDialogFitsViewport(studentPage, `/exam/${attemptId} mobile-palette @ ${vp.name}`);
          // Click Q2 in palette
          await studentPage.locator('[role="dialog"]').getByRole('button', { name: '2', exact: true }).first().click();
        } else {
          await studentPage.locator('aside').getByRole('button', { name: '2', exact: true }).first().click();
        }
        await expect(studentPage.getByText('Question 2', { exact: true })).toBeVisible({ timeout: 10_000 });
        await assertNoHorizontalOverflow(studentPage, `/exam/${attemptId} Q2 @ ${vp.name}`);

        // Navigate back to Q1 using Previous button
        const prevBtn = studentPage.getByRole('button', { name: /Previous/i }).first();
        await expect(prevBtn).toBeVisible();
        await prevBtn.click();
        await expect(studentPage.getByText('Question 1', { exact: true })).toBeVisible({ timeout: 10_000 });
      }

      // Open Submit modal at 360px and submit
      await studentPage.setViewportSize({ width: 360, height: 800 });
      await studentPage.getByRole('button', { name: /Submit/i }).first().click();
      await assertDialogFitsViewport(studentPage, `/exam/${attemptId} submit-modal @ 360px`);

      const submitReq = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${attemptId}/submit`) && r.request().method() === 'POST',
      );
      await studentPage.locator('[role="dialog"]').getByRole('button', { name: /Submit Test|Confirm Submit|Submit/i }).last().click();
      expect([200, 201]).toContain((await submitReq).status());

      await expect(
        studentPage.getByText(/Examination Outcome|Performance Report/i).first(),
      ).toBeVisible({ timeout: 15_000 });

      // Verify Results view at 360px, 768px, 1440px
      for (const vp of VIEWPORTS) {
        await studentPage.setViewportSize({ width: vp.width, height: vp.height });
        await studentPage.waitForTimeout(250);
        await assertNoHorizontalOverflow(studentPage, `/exam/${attemptId} results @ ${vp.name}`);
        await assertTablesWrappedOrFit(studentPage, `/exam/${attemptId} results @ ${vp.name}`);
      }
    } finally {
      for (const testId of createdTestIds) {
        await adminPage.request.delete(`/api/admin/test-series/tests/${testId}`).catch(() => undefined);
      }
      if (createdCategoryId) {
        await adminPage.request.delete(`/api/admin/test-series/categories/${createdCategoryId}`).catch(() => undefined);
      }
      for (const qId of createdQuestionIds) {
        await adminPage.request.delete(`/api/admin/questions/${qId}`).catch(() => undefined);
      }
      await adminCtx.close();
      await studentCtx.close();
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Demo Test active runner, palette, submit modal & scorecard at 360px, 768px, and 1440px', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const phone = `98${Math.floor(10000000 + Math.random() * 89999999)}`;

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/demo-test', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#demo-mobile-input')).toBeVisible({ timeout: 15_000 });
    await assertNoHorizontalOverflow(page, '/demo-test otp-gate @ 360px');

    await page.locator('#demo-mobile-input').fill(phone);
    await page.getByRole('button', { name: /Send OTP/i }).click();
    await expect(page.locator('#demo-otp-input')).toBeVisible({ timeout: 10_000 });
    await page.locator('#demo-otp-input').fill(MOCK_OTP);
    await page.getByRole('button', { name: /Verify & Start Demo Test/i }).click();

    await expect(page.getByRole('button', { name: /Start Free Demo Test/i })).toBeVisible({
      timeout: 15_000,
    });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(200);
      await assertNoHorizontalOverflow(page, `/demo-test lobby @ ${vp.name}`);
    }

    // Start 6-question Quick Drill
    const quickDrillBtn = page.getByRole('button', { name: /Quick Drill/i });
    if (await quickDrillBtn.isVisible()) {
      await quickDrillBtn.click();
    }
    await page.getByRole('button', { name: /Start Free Demo Test/i }).click();
    await expect(page.getByText(/Question 1/i).first()).toBeVisible({ timeout: 15_000 });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      await assertNoHorizontalOverflow(page, `/demo-test runner @ ${vp.name}`);

      if (vp.width < 1024) {
        const paletteBtn = page.locator('button[title="Open Question Palette"]').first();
        await expect(paletteBtn).toBeVisible();
        await paletteBtn.click();
        await assertDialogFitsViewport(page, `/demo-test mobile-palette @ ${vp.name}`);
        await page.locator('[role="dialog"]').getByRole('button', { name: '2', exact: true }).first().click();
      } else {
        await page.locator('aside').getByRole('button', { name: '2', exact: true }).first().click();
      }
      await expect(page.getByText(/Question 2/i).first()).toBeVisible({ timeout: 10_000 });
    }

    // Submit demo test at 360px
    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole('button', { name: /Submit/i }).first().click();
    await assertDialogFitsViewport(page, '/demo-test submit-modal @ 360px');
    await page.locator('[role="dialog"]').getByRole('button', { name: /Submit|Confirm/i }).last().click();

    await expect(page.getByText(/Score|Accuracy|Review|Result/i).first()).toBeVisible({
      timeout: 15_000,
    });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      await assertNoHorizontalOverflow(page, `/demo-test scorecard @ ${vp.name}`);
      await assertTablesWrappedOrFit(page, `/demo-test scorecard @ ${vp.name}`);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
