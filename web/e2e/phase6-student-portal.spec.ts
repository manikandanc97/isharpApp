import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD || '';

async function signInAdmin(page: import('@playwright/test').Page) {
  await page.goto('/administration', { waitUntil: 'domcontentloaded' });
  const res = await page.request.post('/api/auth/admin-login', {
    data: { email: 'admin.primary@example.com', password: TEST_PASSWORD },
  });
  expect(res.status()).toBe(200);
}

async function signInStudent(
  page: import('@playwright/test').Page,
  email: string,
) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  const res = await page.request.post('/api/auth/login', {
    data: { email, password: TEST_PASSWORD },
  });
  expect(res.status()).toBe(200);
}

test.describe('Phase 6 — Student Portal E2E', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('Student eligibility, dashboard, profile, course access, payment gate, and error/retry + empty states', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const internalCtx = await browser.newContext();
    const internalPage = await internalCtx.newPage();
    const paidExtCtx = await browser.newContext();
    const paidExtPage = await paidExtCtx.newPage();
    const unpaidExtCtx = await browser.newContext();
    const unpaidExtPage = await unpaidExtCtx.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    internalPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    internalPage.on('pageerror', (err) => pageErrors.push(err.message));

    try {
      // 1. Internal student: dashboard, profile, course access, tabs, empty DPP filter
      await signInStudent(internalPage, 'student.internal.one@example.com');
      const dashRes = await internalPage.request.get('/api/student/dashboard');
      expect(dashRes.status()).toBe(200);
      const dashJson = (await dashRes.json()) as {
        courses?: unknown[];
        session?: { email?: string };
      };
      expect(Array.isArray(dashJson.courses)).toBe(true);
      expect(dashJson.session?.email).toBe('student.internal.one@example.com');

      const profileRes = await internalPage.request.get('/api/profile');
      expect(profileRes.status()).toBe(200);

      // Error & retry state on /dashboard/student when dashboard returns 503
      let shouldFail = true;
      await internalPage.route('**/api/student/dashboard', async (route) => {
        if (shouldFail) {
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Simulated outage' }),
          });
          return;
        }
        await route.continue();
      });

      await internalPage.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
      await expect(
        internalPage.getByRole('heading', { name: /Service Connection Error/i }),
      ).toBeVisible({ timeout: 20_000 });
      shouldFail = false;
      await internalPage.unroute('**/api/student/dashboard');
      await internalPage.getByRole('button', { name: /Try loading again/i }).click();

      // Recovers to full student portal
      await expect(
        internalPage.getByRole('tab', { name: /^DPP$/i }).first(),
      ).toBeVisible({ timeout: 20_000 });

      const overflow = await internalPage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

      // Switch to DPP tab and verify empty search state
      await internalPage.getByRole('tab', { name: /^DPP$/i }).first().click();
      const dppSearch = internalPage.locator('input[placeholder*="Search" i]').first();
      if ((await dppSearch.count()) > 0) {
        await dppSearch.fill('ZZZ_NONEXISTENT_PHASE6_QUERY_999');
        await expect(
          internalPage.getByText(/No questions|No DPP|match/i).first(),
        ).toBeVisible({ timeout: 10_000 });
      }

      // 2. Paid external student: active access
      await signInStudent(paidExtPage, 'student.external.paid@example.com');
      expect((await paidExtPage.request.get('/api/student/dashboard')).status()).toBe(200);
      await paidExtPage.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
      await expect(
        paidExtPage.getByRole('tab', { name: /^DPP$/i }).first(),
      ).toBeVisible({ timeout: 20_000 });

      // 3. Pending/unpaid external student: 403 + StudentAccessGate
      await signInStudent(unpaidExtPage, 'student.external.pending@example.com');
      const unpaidRes = await unpaidExtPage.request.get('/api/student/dashboard');
      expect(unpaidRes.status()).toBe(403);
      await unpaidExtPage.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
      await expect(
        unpaidExtPage.getByRole('heading', { name: /Academic Plan Required/i }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        unpaidExtPage.getByRole('link', { name: /View 2026 Access Plans/i }),
      ).toBeVisible();

      expect(consoleErrors.filter((e) => !e.includes('503'))).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await internalCtx.close();
      await paidExtCtx.close();
      await unpaidExtCtx.close();
    }
  });

  test('Auto/manual question selection, randomization, live/upcoming/draft visibility, exam result, cross-student isolation, and cross-device DPP persistence', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentACtx = await browser.newContext();
    const studentAPage = await studentACtx.newPage();
    const studentADevice2Ctx = await browser.newContext();
    const studentADevice2Page = await studentADevice2Ctx.newPage();
    const studentBCtx = await browser.newContext();
    const studentBPage = await studentBCtx.newPage();

    const runTag = `P6SP-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentAPage, 'student.internal.one@example.com');
      await signInStudent(studentBPage, 'student.internal.two@example.com');

      // 1. Create 3 PHYSICS questions
      for (let i = 1; i <= 3; i++) {
        const qRes = await adminPage.request.post('/api/admin/questions', {
          data: {
            externalId: `${runTag}-Q${i}`,
            courseCode: 'NEET',
            subjectCode: 'PHYSICS',
            type: 'SINGLE_CORRECT',
            language: 'BILINGUAL',
            difficulty: 'MEDIUM',
            textEn: `${runTag} Physics Q${i}`,
            textTa: `${runTag} இயற்பியல் கேள்வி ${i}`,
            solutionEn: `Secret Solution ${i}`,
            solutionTa: `ரகசிய தீர்வு ${i}`,
            options: [
              { label: '1', textEn: `Opt 1-${i}`, textTa: `விருப்பம் 1-${i}`, isCorrect: true },
              { label: '2', textEn: `Opt 2-${i}`, textTa: `விருப்பம் 2-${i}`, isCorrect: false },
              { label: '3', textEn: `Opt 3-${i}`, textTa: `விருப்பம் 3-${i}`, isCorrect: false },
              { label: '4', textEn: `Opt 4-${i}`, textTa: `விருப்பம் 4-${i}`, isCorrect: false },
            ],
          },
        });
        expect([200, 201], await qRes.text()).toContain(qRes.status());
        createdQuestionIds.push(((await qRes.json()) as { id: string }).id);
      }

      // 2. Verify automatic question generation engine
      const cfgRes = await adminPage.request.get('/api/admin/test-series/config/exam-pattern');
      expect(cfgRes.status()).toBe(200);
      const cfgJson = (await cfgRes.json()) as {
        subjects: Array<{ courseSubjectId: string; subjectCode: string; subjectName: string }>;
      };
      const physicsSub = cfgJson.subjects.find((s) => s.subjectCode === 'PHYSICS');
      expect(physicsSub).toBeTruthy();

      const genRes = await adminPage.request.post('/api/admin/test-series/questions/generate', {
        data: {
          subjectAllocations: [
            {
              courseSubjectId: physicsSub!.courseSubjectId,
              subjectCode: physicsSub!.subjectCode,
              subjectName: physicsSub!.subjectName,
              chapterMode: 'ALL',
              chapterAllocationMode: 'AUTOMATIC',
              questionCount: 2,
            },
          ],
        },
      });
      expect([200, 201], await genRes.text()).toContain(genRes.status());
      const genJson = (await genRes.json()) as { questions?: Array<{ id: string }> };
      expect(genJson.questions?.length).toBe(2);

      // 3. Create Category + LIVE (randomized), UPCOMING, and Draft tests
      const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
        data: { name: `${runTag} Cat`, isActive: true },
      });
      expect([200, 201], await catRes.text()).toContain(catRes.status());
      createdCategoryId = ((await catRes.json()) as { id: string }).id;

      const liveRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} LIVE Test`,
          isActive: true,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'AUTOMATIC',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 3,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          randomizeQuestions: true,
          randomizeOptions: true,
          showResultsImmediately: true,
          questionIds: createdQuestionIds,
        },
      });
      expect([200, 201], await liveRes.text()).toContain(liveRes.status());
      const liveTestId = ((await liveRes.json()) as { id: string }).id;
      createdTestIds.push(liveTestId);

      const upcomingDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
      const upcRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} UPCOMING Test`,
          isActive: true,
          scheduledAt: upcomingDate,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 2,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          questionIds: createdQuestionIds.slice(0, 2),
        },
      });
      expect([200, 201], await upcRes.text()).toContain(upcRes.status());
      const upcomingTestId = ((await upcRes.json()) as { id: string }).id;
      createdTestIds.push(upcomingTestId);

      const draftRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} DRAFT Test`,
          isActive: false,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 2,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          questionIds: createdQuestionIds.slice(0, 2),
        },
      });
      expect([200, 201], await draftRes.text()).toContain(draftRes.status());
      const draftTestId = ((await draftRes.json()) as { id: string }).id;
      createdTestIds.push(draftTestId);

      // 4. Student A checks published/upcoming/draft visibility
      const studentTestsRes = await studentAPage.request.get('/api/student/tests');
      expect(studentTestsRes.status()).toBe(200);
      const studentTests = (await studentTestsRes.json()) as Array<{
        id: string;
        availabilityStatus: string;
      }>;
      expect(studentTests.find((t) => t.id === liveTestId)?.availabilityStatus).toBe('LIVE');
      expect(studentTests.find((t) => t.id === upcomingTestId)?.availabilityStatus).toBe('UPCOMING');
      expect(studentTests.find((t) => t.id === draftTestId)).toBeUndefined();

      // Verify Mock Tests & Learning Activity tabs render in UI
      await studentAPage.goto('/dashboard/student', { waitUntil: 'domcontentloaded' });
      await studentAPage.getByRole('tab', { name: /Mock Tests/i }).first().click();
      await expect(studentAPage.getByText(`${runTag} LIVE Test`).first()).toBeVisible({
        timeout: 15_000,
      });

      // 5. Start LIVE test, verify no answer leak, answer, submit, view result
      const startRes = await studentAPage.request.post(
        `/api/exam/tests/${liveTestId}/start`,
      );
      expect([200, 201], await startRes.text()).toContain(startRes.status());
      const startRaw = await startRes.text();
      expect(startRaw).not.toContain('Secret Solution');
      expect(startRaw).not.toContain('"isCorrect":true');

      const startJson = JSON.parse(startRaw) as {
        attemptId: string;
        questions: Array<{
          id: string;
          options: Array<{ id: string }>;
        }>;
      };
      expect(startJson.questions.length).toBe(3);

      const firstQ = startJson.questions[0]!;
      const ansRes = await studentAPage.request.post(
        `/api/exam/attempts/${startJson.attemptId}/answer`,
        {
          data: {
            questionId: firstQ.id,
            selectedOptionId: firstQ.options[0]!.id,
            isVisited: true,
          },
        },
      );
      expect([200, 201], await ansRes.text()).toContain(ansRes.status());

      const subRes = await studentAPage.request.post(
        `/api/exam/attempts/${startJson.attemptId}/submit`,
        { data: { timeSpentSeconds: 15 } },
      );
      expect([200, 201], await subRes.text()).toContain(subRes.status());

      const resultRes = await studentAPage.request.get(
        `/api/exam/attempts/${startJson.attemptId}/result`,
      );
      expect(resultRes.status()).toBe(200);

      // 6. Cross-student data isolation: Student B cannot read Student A's attempt or result
      expect(
        (
          await studentBPage.request.get(
            `/api/exam/attempts/${startJson.attemptId}`,
          )
        ).status(),
      ).toBeGreaterThanOrEqual(403);
      expect(
        (
          await studentBPage.request.get(
            `/api/exam/attempts/${startJson.attemptId}/result`,
          )
        ).status(),
      ).toBeGreaterThanOrEqual(403);

      // Learning Activity (Analytics) tab renders cleanly
      await studentAPage.getByRole('tab', { name: /Learning Activity/i }).first().click();
      await expect(
        studentAPage.getByText(/Performance|Activity|Accuracy|Roadmap/i).first(),
      ).toBeVisible({ timeout: 10_000 });

      // 7. DPP practice, bookmark & cross-device persistence + Student B isolation
      const targetQId = createdQuestionIds[0]!;
      const dppPutRes = await studentAPage.request.put(
        `/api/student/dpp/states/${targetQId}`,
        { data: { isPracticed: true, isBookmarked: true } },
      );
      expect(dppPutRes.status()).toBe(200);

      // Fresh browser context ("Device 2") for Student A sees persisted DPP state
      await signInStudent(studentADevice2Page, 'student.internal.one@example.com');
      const dppDevice2Res = await studentADevice2Page.request.get(
        `/api/student/dpp/states?questionIds=${targetQId}`,
      );
      expect(dppDevice2Res.status()).toBe(200);
      const dppDevice2Json = (await dppDevice2Res.json()) as {
        practicedIds: string[];
        bookmarkedIds: string[];
      };
      expect(dppDevice2Json.practicedIds).toContain(targetQId);
      expect(dppDevice2Json.bookmarkedIds).toContain(targetQId);

      // Student B does NOT see Student A's DPP state
      const dppBRes = await studentBPage.request.get(
        `/api/student/dpp/states?questionIds=${targetQId}`,
      );
      expect(dppBRes.status()).toBe(200);
      const dppBJson = (await dppBRes.json()) as {
        practicedIds: string[];
        bookmarkedIds: string[];
      };
      expect(dppBJson.practicedIds).not.toContain(targetQId);
      expect(dppBJson.bookmarkedIds).not.toContain(targetQId);
    } finally {
      // Reset Student A's DPP state on targetQId before deleting question
      if (createdQuestionIds[0]) {
        await studentAPage.request
          .put(`/api/student/dpp/states/${createdQuestionIds[0]}`, {
            data: { isPracticed: false, isBookmarked: false },
          })
          .catch(() => undefined);
      }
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
      await studentACtx.close();
      await studentADevice2Ctx.close();
      await studentBCtx.close();
    }
  });
});
