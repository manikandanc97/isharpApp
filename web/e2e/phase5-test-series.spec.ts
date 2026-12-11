import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD || '';

async function signInAdmin(page: import('@playwright/test').Page) {
  await page.goto('/administration', { waitUntil: 'domcontentloaded' });
  const loginRes = await page.request.post('/api/auth/admin-login', {
    data: {
      email: 'admin.primary@example.com',
      password: TEST_PASSWORD,
    },
  });
  expect(loginRes.status()).toBe(200);
}

async function signInStudent(page: import('@playwright/test').Page) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  const loginRes = await page.request.post('/api/auth/login', {
    data: {
      email: 'student.internal.one@example.com',
      password: TEST_PASSWORD,
    },
  });
  expect(loginRes.status()).toBe(200);
}

test.describe('Phase 5 — Test Series & Assessment Configuration E2E', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('Test Series UI renders /admin/test-series, supports category/test CRUD, question assignment, duplicate, reload persistence, and unpublished test confidentiality', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    adminPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    adminPage.on('pageerror', (err) => pageErrors.push(err.message));

    const runTag = `P5TS-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentPage);

      // 1. Verify exam pattern config endpoint
      const cfgRes = await adminPage.request.get('/api/admin/test-series/config/exam-pattern');
      expect(cfgRes.status()).toBe(200);
      const cfgJson = (await cfgRes.json()) as { subjects?: unknown[] };
      expect(Array.isArray(cfgJson.subjects)).toBe(true);

      // 2. Create 2 deterministic questions for test assignment
      for (let i = 1; i <= 2; i++) {
        const qRes = await adminPage.request.post('/api/admin/questions', {
          data: {
            externalId: `${runTag}-Q${i}`,
            courseCode: 'NEET',
            subjectCode: 'PHYSICS',
            type: 'SINGLE_CORRECT',
            language: 'BILINGUAL',
            difficulty: 'MEDIUM',
            textEn: `${runTag} Test Series Physics Q${i}`,
            textTa: `${runTag} தேர்வுத் தொடர் கேள்வி ${i}`,
            solutionEn: `Solution ${i}`,
            solutionTa: `தீர்வு ${i}`,
            options: [
              { label: '1', textEn: 'Opt 1', textTa: 'விருப்பம் 1', isCorrect: true },
              { label: '2', textEn: 'Opt 2', textTa: 'விருப்பம் 2', isCorrect: false },
              { label: '3', textEn: 'Opt 3', textTa: 'விருப்பம் 3', isCorrect: false },
              { label: '4', textEn: 'Opt 4', textTa: 'விருப்பம் 4', isCorrect: false },
            ],
          },
        });
        expect([200, 201], await qRes.text()).toContain(qRes.status());
        const qJson = (await qRes.json()) as { id: string };
        createdQuestionIds.push(qJson.id);
      }

      // 3. Search eligible questions via Test Series engine
      const searchQRes = await adminPage.request.get(
        `/api/admin/test-series/questions/search?query=${encodeURIComponent(runTag)}`,
      );
      expect(searchQRes.status()).toBe(200);
      const searchQJson = (await searchQRes.json()) as { items?: Array<{ id: string }> };
      expect(searchQJson.items?.length ?? 0).toBeGreaterThanOrEqual(2);

      // 4. Create Test Category
      const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
        data: {
          name: `${runTag} Category`,
          description: 'Automated Phase 5 E2E category',
          isActive: true,
        },
      });
      expect([200, 201], await catRes.text()).toContain(catRes.status());
      const catJson = (await catRes.json()) as { id: string; name: string };
      createdCategoryId = catJson.id;
      expect(catJson.name).toBe(`${runTag} Category`);

      // 5. Create unpublished standalone assessment test (isActive: false)
      const createTestRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} Draft Mock Test`,
          description: 'Unpublished test confidentiality check',
          isActive: false,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 45,
          totalQuestions: 2,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          questionIds: createdQuestionIds,
        },
      });
      expect([200, 201], await createTestRes.text()).toContain(createTestRes.status());
      const createdTest = (await createTestRes.json()) as { id: string; title: string };
      createdTestIds.push(createdTest.id);

      // 6. Unpublished test MUST NOT appear in student tests listing
      const studentUnpubRes = await studentPage.request.get('/api/student/tests');
      expect(studentUnpubRes.status()).toBe(200);
      const studentUnpubBody = await studentUnpubRes.text();
      expect(studentUnpubBody).not.toContain(createdTest.id);
      expect(studentUnpubBody).not.toContain(`${runTag} Draft Mock Test`);

      // 7. Activate and rename test
      const patchRes = await adminPage.request.patch(
        `/api/admin/test-series/tests/${createdTest.id}`,
        {
          data: {
            title: `${runTag} Published Mock Test`,
            isActive: true,
          },
        },
      );
      expect(patchRes.status()).toBe(200);
      const patchedTest = (await patchRes.json()) as { title: string; isActive: boolean };
      expect(patchedTest.title).toBe(`${runTag} Published Mock Test`);
      expect(patchedTest.isActive).toBe(true);

      // 8. Verify persistence via GET and duplicate test
      const getTestRes = await adminPage.request.get(
        `/api/admin/test-series/tests/${createdTest.id}`,
      );
      expect(getTestRes.status()).toBe(200);
      const fetchedTest = (await getTestRes.json()) as {
        id: string;
        title: string;
        questions?: Array<{ questionId: string }>;
      };
      expect(fetchedTest.title).toBe(`${runTag} Published Mock Test`);
      expect(fetchedTest.questions?.length ?? 0).toBe(2);

      const dupRes = await adminPage.request.post(
        `/api/admin/test-series/tests/${createdTest.id}/duplicate`,
        {
          data: { title: `${runTag} Duplicated Test` },
        },
      );
      expect([200, 201], await dupRes.text()).toContain(dupRes.status());
      const dupJson = (await dupRes.json()) as { id: string; title: string };
      createdTestIds.push(dupJson.id);
      expect(dupJson.title).toContain(runTag);

      // 9. Navigate to /admin/test-series UI and verify category & tests render with 0 errors
      await adminPage.goto(`/admin/test-series?category=${createdCategoryId}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(
        adminPage.getByRole('heading', { name: 'Test Series' }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        adminPage.getByText(`${runTag} Category`).first(),
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        adminPage.getByText(`${runTag} Published Mock Test`).first(),
      ).toBeVisible({ timeout: 15_000 });

      // Verify desktop horizontal overflow is 0
      const overflow = await adminPage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      for (const testId of createdTestIds) {
        await adminPage.request
          .delete(`/api/admin/test-series/tests/${testId}`)
          .catch(() => undefined);
      }
      if (createdCategoryId) {
        await adminPage.request
          .delete(`/api/admin/test-series/categories/${createdCategoryId}`)
          .catch(() => undefined);
      }
      for (const qId of createdQuestionIds) {
        await adminPage.request
          .delete(`/api/admin/questions/${qId}`)
          .catch(() => undefined);
      }
      await adminCtx.close();
      await studentCtx.close();
    }
  });

  test('Test Series RBAC: student and anonymous callers fail closed on admin endpoints', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();

    try {
      await signInStudent(studentPage);
      expect(
        (await studentPage.request.get('/api/admin/test-series/categories')).status(),
      ).toBe(403);
      expect(
        (await studentPage.request.get('/api/admin/test-series/tests')).status(),
      ).toBe(403);
      expect(
        (
          await studentPage.request.get(
            '/api/admin/test-series/config/exam-pattern',
          )
        ).status(),
      ).toBe(403);

      expect(
        (await anonPage.request.get('/api/admin/test-series/categories')).status(),
      ).toBe(401);
      expect(
        (await anonPage.request.get('/api/admin/test-series/tests')).status(),
      ).toBe(401);
    } finally {
      await studentCtx.close();
      await anonCtx.close();
    }
  });
});
