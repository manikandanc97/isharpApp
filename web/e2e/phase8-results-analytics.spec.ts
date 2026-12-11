import ExcelJS from 'exceljs';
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

async function createNeetQuestion(
  adminPage: import('@playwright/test').Page,
  params: {
    externalId: string;
    subjectCode: 'PHYSICS' | 'CHEMISTRY' | 'BIOLOGY';
    textEn: string;
    solutionEn: string;
  },
) {
  const res = await adminPage.request.post('/api/admin/questions', {
    data: {
      externalId: params.externalId,
      courseCode: 'NEET',
      subjectCode: params.subjectCode,
      type: 'SINGLE_CORRECT',
      language: 'ENGLISH',
      difficulty: 'MEDIUM',
      textEn: params.textEn,
      solutionEn: params.solutionEn,
      options: [
        { label: '1', textEn: `${params.externalId} Opt A (Correct)`, isCorrect: true },
        { label: '2', textEn: `${params.externalId} Opt B`, isCorrect: false },
        { label: '3', textEn: `${params.externalId} Opt C`, isCorrect: false },
        { label: '4', textEn: `${params.externalId} Opt D`, isCorrect: false },
      ],
    },
  });
  expect([200, 201], await res.text()).toContain(res.status());
  return ((await res.json()) as { id: string }).id;
}

async function createSeriesWithCategory(
  adminPage: import('@playwright/test').Page,
  runTag: string,
) {
  const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
    data: { name: `${runTag} Cat`, isActive: true },
  });
  expect([200, 201], await catRes.text()).toContain(catRes.status());
  const categoryId = ((await catRes.json()) as { id: string }).id;

  const seriesRes = await adminPage.request.post('/api/admin/test-series', {
    data: {
      title: `${runTag} Series`,
      categoryId,
      courseCode: 'NEET',
      isActive: true,
    },
  });
  expect([200, 201], await seriesRes.text()).toContain(seriesRes.status());
  const seriesId = ((await seriesRes.json()) as { id: string }).id;

  return { categoryId, seriesId };
}

async function createAndPublishTest(
  adminPage: import('@playwright/test').Page,
  params: {
    categoryId: string;
    code: string;
    title: string;
    questionIds: string[];
    showResultsImmediately: boolean;
    maxAttempts?: number;
  },
) {
  const createRes = await adminPage.request.post('/api/admin/test-series/tests', {
    data: {
      categoryId: params.categoryId,
      code: params.code,
      title: params.title,
      description: `${params.title} description`,
      testType: 'CUSTOM_TEST',
      examPatternMode: 'MANUAL',
      questionSelectionMode: 'MANUAL',
      durationMode: 'MANUAL',
      durationMinutes: 60,
      totalQuestions: params.questionIds.length,
      totalMarks: params.questionIds.length * 4,
      hasNegativeMarking: true,
      correctMarks: 4,
      negativeMarks: 1,
      randomizeQuestions: false,
      randomizeOptions: false,
      showResultsImmediately: params.showResultsImmediately,
      maxAttempts: params.maxAttempts ?? 1,
      isActive: true,
      questionIds: params.questionIds,
    },
  });
  expect([200, 201], await createRes.text()).toContain(createRes.status());
  return (await createRes.json()) as { id: string; testSeriesId: string };
}

type StartedAttemptPayload = {
  attemptId: string;
  questions: Array<{
    id: string;
    textEn: string;
    options: Array<{ id: string; textEn: string }>;
  }>;
};

async function startAndSubmitAttemptViaApi(
  studentPage: import('@playwright/test').Page,
  testId: string,
  answerSelector: (
    q: StartedAttemptPayload['questions'][number],
    index: number,
  ) => string | null,
) {
  const startRes = await studentPage.request.post(`/api/exam/tests/${testId}/start`);
  expect([200, 201], await startRes.text()).toContain(startRes.status());
  const attempt = (await startRes.json()) as StartedAttemptPayload;

  for (let i = 0; i < attempt.questions.length; i += 1) {
    const q = attempt.questions[i];
    const optId = answerSelector(q, i);
    if (optId) {
      const saveRes = await studentPage.request.post(
        `/api/exam/attempts/${attempt.attemptId}/answer`,
        {
          data: {
            questionId: q.id,
            selectedOptionId: optId,
            isVisited: true,
          },
        },
      );
      expect([200, 201], await saveRes.text()).toContain(saveRes.status());
    }
  }

  const submitRes = await studentPage.request.post(
    `/api/exam/attempts/${attempt.attemptId}/submit`,
    { data: { timeSpentSeconds: 90 } },
  );
  expect([200, 201], await submitRes.text()).toContain(submitRes.status());
  return attempt.attemptId;
}

test.describe('Phase 8 — Results & Analytics E2E', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('Result release settings, solution visibility, student scorecard, historical analytics, empty state, and cross-student isolation', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentACtx = await browser.newContext();
    const studentAPage = await studentACtx.newPage();
    const studentBCtx = await browser.newContext();
    const studentBPage = await studentBCtx.newPage();

    const runTag = `P8RES-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    studentAPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    studentAPage.on('pageerror', (err) => pageErrors.push(err.message));

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentAPage, 'student.internal.one@example.com');
      await signInStudent(studentBPage, 'student.internal.two@example.com');

      // 4 NEET questions: 2 Physics, 1 Chemistry, 1 Biology
      createdQuestionIds.push(
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-P1`,
          subjectCode: 'PHYSICS',
          textEn: `${runTag} Physics Q1`,
          solutionEn: `${runTag}_SECRET_SOL_P1`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-P2`,
          subjectCode: 'PHYSICS',
          textEn: `${runTag} Physics Q2`,
          solutionEn: `${runTag}_SECRET_SOL_P2`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-C1`,
          subjectCode: 'CHEMISTRY',
          textEn: `${runTag} Chemistry Q3`,
          solutionEn: `${runTag}_SECRET_SOL_C1`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-B1`,
          subjectCode: 'BIOLOGY',
          textEn: `${runTag} Biology Q4`,
          solutionEn: `${runTag}_SECRET_SOL_B1`,
        }),
      );

      const { categoryId } = await createSeriesWithCategory(
        adminPage,
        runTag,
      );
      createdCategoryId = categoryId;

      const { id: test1Id, testSeriesId: test1SeriesId } =
        await createAndPublishTest(adminPage, {
          categoryId,
          code: `${runTag}-T1`,
          title: `${runTag} Withheld Test`,
          questionIds: createdQuestionIds,
          showResultsImmediately: false,
        });
      createdTestIds.push(test1Id);

      const { id: test2Id } = await createAndPublishTest(adminPage, {
        categoryId,
        code: `${runTag}-T2`,
        title: `${runTag} Released Test`,
        questionIds: createdQuestionIds,
        showResultsImmediately: true,
      });
      createdTestIds.push(test2Id);

      // Baseline student A dashboard analytics before submitting
      const dashBeforeRes = await studentAPage.request.get('/api/student/dashboard');
      expect(dashBeforeRes.status()).toBe(200);
      const dashBefore = (await dashBeforeRes.json()) as {
        analytics: {
          totalAttempts: number;
          releasedResultsCount: number;
          withheldResultsCount: number;
        };
      };

      // Student A submits Test 1 (withheld): P1 correct (+4), P2 wrong (-1), C1 correct (+4), B1 skipped (0) => 7/16
      const attempt1Id = await startAndSubmitAttemptViaApi(
        studentAPage,
        test1Id,
        (q, idx) => {
          if (idx === 0) return q.options.find((o) => o.textEn.includes('(Correct)'))!.id;
          if (idx === 1) return q.options.find((o) => !o.textEn.includes('(Correct)'))!.id;
          if (idx === 2) return q.options.find((o) => o.textEn.includes('(Correct)'))!.id;
          return null;
        },
      );

      // 1) Verify withheld result & hidden solutions via API and UI
      const withheldApiRes = await studentAPage.request.get(
        `/api/exam/attempts/${attempt1Id}/result`,
      );
      expect(withheldApiRes.status()).toBe(200);
      const withheldJson = (await withheldApiRes.json()) as Record<string, unknown>;
      expect(withheldJson.resultsWithheld).toBe(true);
      expect(withheldJson.review).toBeNull();
      expect(withheldJson.score).toBeUndefined();
      expect(JSON.stringify(withheldJson)).not.toContain(`${runTag}_SECRET_SOL_`);

      await studentAPage.goto(`/exam/${attempt1Id}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(
        studentAPage.getByText('Examination Submitted Successfully'),
      ).toBeVisible({ timeout: 20_000 });
      await expect(studentAPage.getByText('SUBMITTED', { exact: true })).toBeVisible();
      await expect(studentAPage.getByText('Marks Scored')).toHaveCount(0);
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P1`)).toHaveCount(0);

      // Check Student A Analytics tab shows withheld banner & excludes Test 1 from released list
      await studentAPage.goto('/dashboard/student', {
        waitUntil: 'domcontentloaded',
      });
      await studentAPage
        .getByRole('tab', { name: /Learning Activity/i })
        .click({ timeout: 20_000 });
      await expect(
        studentAPage.getByText(/awaiting result release/i),
      ).toBeVisible({ timeout: 20_000 });
      await expect(studentAPage.getByText(`${runTag} Withheld Test`)).toHaveCount(0);

      // 2) Admin releases Test 1 results (showResultsImmediately: true)
      const releaseRes = await adminPage.request.patch(
        `/api/admin/test-series/${test1SeriesId}/tests/${test1Id}`,
        { data: { showResultsImmediately: true } },
      );
      expect(releaseRes.status(), await releaseRes.text()).toBe(200);

      // Verify Student A now sees full scorecard, subject-wise marks, and solutions
      await studentAPage.goto(`/exam/${attempt1Id}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(studentAPage.getByText('EVALUATED', { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await expect(studentAPage.getByText('Marks Scored')).toBeVisible();
      await expect(studentAPage.getByText('7 / 16')).toBeVisible();
      await expect(studentAPage.getByText('67%')).toBeVisible();

      // Subject-wise breakdown: Physics 3, Chemistry 4, Biology 0
      await expect(studentAPage.getByText('Subject-Wise Score Breakdown')).toBeVisible();
      await expect(studentAPage.getByText('3 Marks', { exact: true })).toBeVisible();
      await expect(studentAPage.getByText('4 Marks', { exact: true })).toBeVisible();
      await expect(studentAPage.getByText('0 Marks', { exact: true })).toBeVisible();

      // Solution review & filter pills
      await expect(
        studentAPage.getByText('Question-by-Question Solution Review'),
      ).toBeVisible();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P1`)).toBeVisible();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_B1`)).toBeVisible();

      await studentAPage.getByRole('button', { name: 'Correct (2)' }).click();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P1`)).toBeVisible();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P2`)).toHaveCount(0);

      await studentAPage.getByRole('button', { name: 'Incorrect (1)' }).click();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P2`)).toBeVisible();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P1`)).toHaveCount(0);

      await studentAPage.getByRole('button', { name: 'Skipped (1)' }).click();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_B1`)).toBeVisible();
      await expect(studentAPage.getByText(`${runTag}_SECRET_SOL_P2`)).toHaveCount(0);

      await studentAPage.getByRole('button', { name: 'All (4)' }).click();

      // 3) Student A submits Test 2 (all 4 correct => 16/16) & verify historical consistency
      const attempt2Id = await startAndSubmitAttemptViaApi(
        studentAPage,
        test2Id,
        (q) => q.options.find((o) => o.textEn.includes('(Correct)'))!.id,
      );

      const dashAfterRes = await studentAPage.request.get('/api/student/dashboard');
      expect(dashAfterRes.status()).toBe(200);
      const dashAfter = (await dashAfterRes.json()) as {
        analytics: {
          totalAttempts: number;
          releasedResultsCount: number;
          withheldResultsCount: number;
          highestScore: number;
          recentResults: Array<{
            attemptId: string;
            testTitle: string;
            score: number;
            maxMarks: number;
          }>;
        };
      };

      expect(dashAfter.analytics.totalAttempts).toBe(
        dashBefore.analytics.totalAttempts + 2,
      );
      expect(dashAfter.analytics.releasedResultsCount).toBe(
        dashBefore.analytics.releasedResultsCount + 2,
      );
      expect(dashAfter.analytics.withheldResultsCount).toBe(
        dashBefore.analytics.withheldResultsCount,
      );
      expect(dashAfter.analytics.highestScore).toBeGreaterThanOrEqual(16);
      expect(dashAfter.analytics.recentResults[0]?.attemptId).toBe(attempt2Id);
      expect(dashAfter.analytics.recentResults[1]?.attemptId).toBe(attempt1Id);

      await studentAPage.goto('/dashboard/student', {
        waitUntil: 'domcontentloaded',
      });
      await studentAPage
        .getByRole('tab', { name: /Learning Activity/i })
        .click({ timeout: 20_000 });
      const releasedRow = studentAPage
        .locator('tr', { hasText: `${runTag} Released Test` })
        .first();
      await expect(releasedRow).toBeVisible({ timeout: 20_000 });
      await expect(releasedRow.getByText('16 / 16')).toBeVisible();

      const withheldRow = studentAPage
        .locator('tr', { hasText: `${runTag} Withheld Test` })
        .first();
      await expect(withheldRow).toBeVisible();
      await expect(withheldRow.getByText('7 / 16')).toBeVisible();

      // Clicking View Report opens the historical scorecard
      await releasedRow.getByRole('link', { name: 'View Report' }).click();
      await studentAPage.waitForURL(new RegExp(`/exam/${attempt2Id}`), {
        timeout: 15_000,
      });
      await expect(
        studentAPage.getByText(`${runTag} Released Test – Performance Report`),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        studentAPage.locator('p', { hasText: '16 / 16' }),
      ).toBeVisible({ timeout: 15_000 });

      // 4) Cross-student isolation & non-existent attempt error state
      const crossApiRes = await studentBPage.request.get(
        `/api/exam/attempts/${attempt1Id}/result`,
      );
      expect(crossApiRes.status()).toBe(403);

      const studentBDashRes = await studentBPage.request.get('/api/student/dashboard');
      expect(studentBDashRes.status()).toBe(200);
      const studentBDashJson = (await studentBDashRes.json()) as {
        analytics: { recentResults: Array<{ attemptId: string }> };
      };
      const studentBAttemptIds = studentBDashJson.analytics.recentResults.map(
        (r) => r.attemptId,
      );
      expect(studentBAttemptIds).not.toContain(attempt1Id);
      expect(studentBAttemptIds).not.toContain(attempt2Id);

      await studentBPage.goto(`/exam/${attempt1Id}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(studentBPage.getByText('Examination Access Error')).toBeVisible({
        timeout: 15_000,
      });
      await expect(
        studentBPage.getByRole('button', { name: /Return to Dashboard/i }),
      ).toBeVisible();
      await expect(studentBPage.getByText(`${runTag}_SECRET_SOL_P1`)).toHaveCount(0);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);

      // Non-existent attempt UUID error state (expected 404 console error)
      await studentAPage.goto('/exam/00000000-0000-4000-8000-000000000000', {
        waitUntil: 'domcontentloaded',
      });
      await expect(studentAPage.getByText('Examination Access Error')).toBeVisible({
        timeout: 15_000,
      });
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
      await studentACtx.close();
      await studentBCtx.close();
    }
  });

  test('Admin results list, search, cohort filters, pagination, empty/error states, and Excel export accuracy', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const adminCtx = await browser.newContext({ acceptDownloads: true });
    const adminPage = await adminCtx.newPage();
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    const runTag = `P8ADM-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    adminPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    adminPage.on('pageerror', (err) => pageErrors.push(err.message));

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentPage, 'student.internal.one@example.com');

      const qId = await createNeetQuestion(adminPage, {
        externalId: `${runTag}-P1`,
        subjectCode: 'PHYSICS',
        textEn: `${runTag} Physics Q1`,
        solutionEn: `${runTag} Solution`,
      });
      createdQuestionIds.push(qId);

      const { categoryId } = await createSeriesWithCategory(
        adminPage,
        runTag,
      );
      createdCategoryId = categoryId;

      // Create a test with formula-like prefix to verify Excel formula injection sanitization
      const { id: formulaTestId } = await createAndPublishTest(adminPage, {
        categoryId,
        code: `${runTag}-F1`,
        title: `=${runTag}-FormulaTest`,
        questionIds: [qId],
        showResultsImmediately: true,
        maxAttempts: 12,
      });
      createdTestIds.push(formulaTestId);

      // Check existing results count; submit enough attempts so total leaderboard rows >= 11 for pagination
      const initialRes = await adminPage.request.get('/api/admin/results');
      expect(initialRes.status()).toBe(200);
      const initialJson = (await initialRes.json()) as {
        leaderboard: Array<unknown>;
      };
      const neededForPagination = Math.max(2, 11 - initialJson.leaderboard.length);

      for (let i = 0; i < neededForPagination; i += 1) {
        await startAndSubmitAttemptViaApi(studentPage, formulaTestId, (q) =>
          q.options.find((o) => o.textEn.includes('(Correct)'))!.id,
        );
      }

      // Navigate to Admin Results page
      await adminPage.goto('/admin/results', { waitUntil: 'domcontentloaded' });
      await expect(
        adminPage.getByRole('heading', { name: /Results & Analytics/i }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        adminPage.getByText('Student Leaderboard & Rank Registry'),
      ).toBeVisible();

      // Verify pagination (> 10 rows => page 1 and page 2)
      const paginationNav = adminPage.getByRole('navigation', {
        name: 'Table pagination',
      });
      await expect(paginationNav).toBeVisible();
      await expect(paginationNav.getByRole('button', { name: '2' })).toBeVisible();
      await paginationNav.getByRole('button', { name: '2' }).click();
      await expect(paginationNav.getByText(/Showing 11–/)).toBeVisible();
      await paginationNav.getByRole('button', { name: '1' }).click();

      // Verify search filter
      const searchInput = adminPage.getByPlaceholder('Search student or ID...');
      await searchInput.fill(runTag);
      await expect(
        adminPage.getByText(`=${runTag}-FormulaTest`).first(),
      ).toBeVisible();

      // Verify cohort filters (INTERNAL vs EXTERNAL)
      await adminPage.getByRole('button', { name: 'INTERNAL', exact: true }).click();
      await expect(
        adminPage.getByText(`=${runTag}-FormulaTest`).first(),
      ).toBeVisible();

      await adminPage.getByRole('button', { name: 'EXTERNAL', exact: true }).click();
      await expect(
        adminPage.getByText('No Leaderboard Records Found'),
      ).toBeVisible();
      await expect(
        adminPage.getByRole('button', { name: 'Clear all filters' }),
      ).toBeVisible();

      // Empty search state & Clear all filters recovery
      await adminPage.getByRole('button', { name: 'Clear all filters' }).click();
      await expect(searchInput).toHaveValue('');
      await expect(adminPage.locator('tbody tr').first()).toBeVisible();
      await searchInput.fill(runTag);
      await expect(
        adminPage.getByText(`=${runTag}-FormulaTest`).first(),
      ).toBeVisible();

      await searchInput.fill(`${runTag}-NO-SUCH-STUDENT-XYZ`);
      await expect(
        adminPage.getByText('No Leaderboard Records Found'),
      ).toBeVisible();
      await adminPage.getByRole('button', { name: 'Clear all filters' }).click();

      // Verify Excel export accuracy & formula sanitization
      const [download] = await Promise.all([
        adminPage.waitForEvent('download'),
        adminPage.getByRole('button', { name: /Export Excel/i }).click(),
      ]);
      expect(download.suggestedFilename()).toMatch(
        /^isharp-neet-results-leaderboard-\d+\.xlsx$/,
      );

      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(downloadPath!);
      const sheet = workbook.getWorksheet('NEET Results Leaderboard');
      expect(sheet).toBeDefined();

      const headerRow = sheet!.getRow(1).values as Array<unknown>;
      expect(headerRow.slice(1)).toEqual([
        'Rank',
        'Student ID',
        'Student Name',
        'Category',
        'Test Paper',
        'Score',
        'Total Marks',
        'Percentage',
        'Accuracy %',
        'Percentile',
        'Physics Score',
        'Chemistry Score',
        'Biology Score',
        'Submitted At',
      ]);

      const exportedTestNames: string[] = [];
      let foundFormulaRow = false;
      sheet!.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const testPaperCell = String(row.getCell(5).value ?? '');
        exportedTestNames.push(testPaperCell);
        if (testPaperCell.includes(runTag)) {
          foundFormulaRow = true;
          // Formula injection must be neutralized with leading apostrophe
          expect(testPaperCell).toBe(`'=${runTag}-FormulaTest`);
          expect(row.getCell(6).value).toBe(4);
          expect(row.getCell(7).value).toBe(4);
          expect(row.getCell(8).value).toBe('100%');
          expect(row.getCell(9).value).toBe('100%');
          expect(row.getCell(11).value).toBe(4);
        }
      });
      expect(foundFormulaRow).toBe(true);
      expect(exportedTestNames.length).toBeGreaterThanOrEqual(11);

      // Verify API error state on Admin Results
      await adminPage.route('**/api/admin/results*', async (route) => {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated results failure' }),
        });
      });
      await adminPage.getByRole('button', { name: /^Sync$/i }).click();
      await expect(
        adminPage.getByText('Failed to load results and performance analytics'),
      ).toBeVisible({ timeout: 10_000 });
      await adminPage.unroute('**/api/admin/results*');

      expect(consoleErrors.filter((e) => !e.includes('500'))).toEqual([]);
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
});
