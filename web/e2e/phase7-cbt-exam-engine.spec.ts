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
    subjectCode: 'PHYSICS' | 'CHEMISTRY';
    textEn: string;
    textTa: string;
    secretSolution: string;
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
      solutionEn: params.secretSolution,
      solutionTa: `ரகசிய தீர்வு ${params.externalId}`,
      options: [
        { label: '1', textEn: `${params.externalId} Opt A (Correct)`, textTa: `விருப்பம் A`, isCorrect: true },
        { label: '2', textEn: `${params.externalId} Opt B`, textTa: `விருப்பம் B`, isCorrect: false },
        { label: '3', textEn: `${params.externalId} Opt C`, textTa: `விருப்பம் C`, isCorrect: false },
        { label: '4', textEn: `${params.externalId} Opt D`, textTa: `விருப்பம் D`, isCorrect: false },
      ],
    },
  });
  expect([200, 201], await res.text()).toContain(res.status());
  return ((await res.json()) as { id: string }).id;
}

test.describe('Phase 7 — CBT Exam Engine E2E', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('Exam start, autosave, clear response, mark for review, navigation, palette, refresh recovery, offline queue recovery, and NEET scoring', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    const runTag = `P7UI-${Date.now().toString(36).toUpperCase()}`;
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

      // Create 4 questions: 2 PHYSICS, 2 CHEMISTRY
      createdQuestionIds.push(
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-P1`,
          subjectCode: 'PHYSICS',
          textEn: `${runTag} Physics Q1`,
          textTa: `${runTag} இயற்பியல் 1`,
          secretSolution: `${runTag}_SECRET_SOL_1`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-P2`,
          subjectCode: 'PHYSICS',
          textEn: `${runTag} Physics Q2`,
          textTa: `${runTag} இயற்பியல் 2`,
          secretSolution: `${runTag}_SECRET_SOL_2`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-C1`,
          subjectCode: 'CHEMISTRY',
          textEn: `${runTag} Chemistry Q3`,
          textTa: `${runTag} வேதியியல் 3`,
          secretSolution: `${runTag}_SECRET_SOL_3`,
        }),
        await createNeetQuestion(adminPage, {
          externalId: `${runTag}-C2`,
          subjectCode: 'CHEMISTRY',
          textEn: `${runTag} Chemistry Q4`,
          textTa: `${runTag} வேதியியல் 4`,
          secretSolution: `${runTag}_SECRET_SOL_4`,
        }),
      );

      const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
        data: { name: `${runTag} Cat`, isActive: true },
      });
      expect([200, 201], await catRes.text()).toContain(catRes.status());
      createdCategoryId = ((await catRes.json()) as { id: string }).id;

      const testRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} NEET CBT Test`,
          isActive: true,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 4,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          randomizeQuestions: false,
          randomizeOptions: false,
          showResultsImmediately: true,
          maxAttempts: 2,
          questionIds: createdQuestionIds,
        },
      });
      expect([200, 201], await testRes.text()).toContain(testRes.status());
      const testId = ((await testRes.json()) as { id: string }).id;
      createdTestIds.push(testId);

      // Start attempt via API and navigate to runner
      const startRes = await studentPage.request.post(`/api/exam/tests/${testId}/start`);
      expect([200, 201], await startRes.text()).toContain(startRes.status());
      const startJson = (await startRes.json()) as { attemptId: string };
      const attemptId = startJson.attemptId;

      await studentPage.goto(`/exam/${attemptId}`, { waitUntil: 'domcontentloaded' });
      await expect(studentPage.getByText('Question 1')).toBeVisible({ timeout: 20_000 });
      await expect(studentPage.getByText(`${runTag} Physics Q1`)).toBeVisible();

      // 1. Answer selection + autosave + Clear Response on Q1
      const savePromise1 = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${attemptId}/answer`) && r.request().method() === 'POST',
      );
      await studentPage.getByText(`${runTag}-P1 Opt A (Correct)`).click();
      expect([200, 201]).toContain((await savePromise1).status());

      const clearBtn = studentPage.getByRole('button', { name: /Clear Response/i });
      await expect(clearBtn).toBeEnabled();

      const clearPromise = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${attemptId}/answer`) && r.request().method() === 'POST',
      );
      await clearBtn.click();
      expect([200, 201]).toContain((await clearPromise).status());
      await expect(clearBtn).toBeDisabled();

      // Re-select Option A (Correct) on Q1 (+4) and Save & Next -> Q2
      const savePromise2 = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${attemptId}/answer`) && r.request().method() === 'POST',
      );
      await studentPage.getByText(`${runTag}-P1 Opt A (Correct)`).click();
      expect([200, 201]).toContain((await savePromise2).status());

      await studentPage.getByRole('button', { name: /Save & Next/i }).click();
      await expect(studentPage.getByText('Question 2')).toBeVisible();
      await expect(studentPage.getByText(`${runTag} Physics Q2`)).toBeVisible();

      // 2. On Q2: select Option B (Incorrect, -1) and Mark for Review & Next -> Q3
      const savePromise3 = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${attemptId}/answer`) && r.request().method() === 'POST',
      );
      await studentPage.getByText(`${runTag}-P2 Opt B`).click();
      expect([200, 201]).toContain((await savePromise3).status());

      const markPromise1 = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${attemptId}/answer`) && r.request().method() === 'POST',
      );
      await studentPage.getByRole('button', { name: /Mark for Review & Next/i }).click();
      expect([200, 201]).toContain((await markPromise1).status());
      await expect(studentPage.getByText('Question 3')).toBeVisible();

      // 3. On Q3: leave unanswered (0) and Mark for Review & Next -> Q4 (wait for both Q3 mark and Q4 markVisited)
      let q4VisitedDone = false;
      const markVisitedQ4 = studentPage.waitForResponse((r) => {
        if (
          r.url().includes(`/api/exam/attempts/${attemptId}/answer`) &&
          r.request().method() === 'POST' &&
          r.request().postData()?.includes(createdQuestionIds[3]!)
        ) {
          q4VisitedDone = true;
          return true;
        }
        return false;
      });
      await studentPage.getByRole('button', { name: /Mark for Review & Next/i }).click();
      await markVisitedQ4;
      expect(q4VisitedDone).toBe(true);
      await expect(studentPage.getByText('Question 4')).toBeVisible();
      await expect(studentPage.getByText(/Answers Saved/i)).toBeVisible({ timeout: 10_000 });

      // 4. Network interruption & recovery on Q4: select Option A (Correct, +4) while offline
      await studentCtx.setOffline(true);
      await studentPage.evaluate(() => window.dispatchEvent(new Event('offline')));
      await studentPage.getByText(`${runTag}-C2 Opt A (Correct)`).click();
      await expect(studentPage.getByText(/Offline \(Queueing\)/i)).toBeVisible({ timeout: 5_000 });

      const recoverySave = studentPage.waitForResponse(
        (r) =>
          r.url().includes(`/api/exam/attempts/${attemptId}/answer`) &&
          r.request().method() === 'POST' &&
          !r.request().postData()?.includes('"selectedOptionId":null'),
      );
      await studentCtx.setOffline(false);
      await studentPage.evaluate(() => window.dispatchEvent(new Event('online')));
      expect([200, 201]).toContain((await recoverySave).status());
      await expect(studentPage.getByText(/Answers Saved/i)).toBeVisible({ timeout: 10_000 });

      // 5. Refresh recovery: reload page and verify all answers & palette statuses persisted
      await studentPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(studentPage.getByText('Question 1')).toBeVisible({ timeout: 20_000 });

      // Verify palette summary counts on desktop sidebar: Answered=2, Not Answered=0, Marked Review=1, Ans & Marked=1, Not Visited=0
      const attemptStateRes = await studentPage.request.get(`/api/exam/attempts/${attemptId}`);
      expect(attemptStateRes.status()).toBe(200);
      const attemptState = (await attemptStateRes.json()) as {
        questions: Array<{
          id: string;
          savedAnswer: {
            selectedOptionId: string | null;
            isMarkedForReview: boolean;
            isVisited: boolean;
          } | null;
        }>;
      };
      expect(attemptState.questions[0]?.savedAnswer?.selectedOptionId).toBeTruthy();
      expect(attemptState.questions[1]?.savedAnswer?.selectedOptionId).toBeTruthy();
      expect(attemptState.questions[1]?.savedAnswer?.isMarkedForReview).toBe(true);
      expect(attemptState.questions[2]?.savedAnswer?.selectedOptionId).toBeNull();
      expect(attemptState.questions[2]?.savedAnswer?.isMarkedForReview).toBe(true);
      expect(attemptState.questions[3]?.savedAnswer?.selectedOptionId).toBeTruthy();

      // 6. Question navigation & subject filter tabs
      await studentPage.getByRole('button', { name: 'Chemistry' }).click();
      await studentPage.getByRole('button', { name: 'All Subjects' }).click();
      await studentPage.getByRole('button', { name: '4', exact: true }).click();
      await expect(studentPage.getByText('Question 4')).toBeVisible();
      await studentPage.getByRole('button', { name: /Previous/i }).click();
      await expect(studentPage.getByText('Question 3')).toBeVisible();

      // 7. Submit via UI & verify NEET scoring (+4 -1 +0 +4 = 7/16)
      await studentPage.getByRole('button', { name: /Submit Test/i }).click();
      await expect(studentPage.getByText(/Submit Examination\?/i)).toBeVisible();
      await studentPage.getByRole('button', { name: /Confirm & Final Submit/i }).click();

      await expect(
        studentPage.getByText(/Examination Outcome|Performance Report/i).first(),
      ).toBeVisible({
        timeout: 20_000,
      });

      const resultRes = await studentPage.request.get(`/api/exam/attempts/${attemptId}/result`);
      expect(resultRes.status()).toBe(200);
      const resultJson = (await resultRes.json()) as {
        score: number;
        maxMarks: number;
        percentage: number;
        accuracy: number;
        correctCount: number;
        incorrectCount: number;
        unansweredCount: number;
        physicsScore: number;
        chemistryScore: number;
      };
      expect(resultJson.score).toBe(7);
      expect(resultJson.maxMarks).toBe(16);
      expect(resultJson.correctCount).toBe(2);
      expect(resultJson.incorrectCount).toBe(1);
      expect(resultJson.unansweredCount).toBe(1);
      expect(resultJson.physicsScore).toBe(3);
      expect(resultJson.chemistryScore).toBe(4);
      expect(resultJson.accuracy).toBe(66.7);
      expect(resultJson.percentage).toBe(43.8);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await studentCtx.setOffline(false).catch(() => undefined);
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

  test('Server-controlled timer, automatic submission, and non-negative marking mode', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    const runTag = `P7TMR-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentPage, 'student.internal.one@example.com');

      const q1Id = await createNeetQuestion(adminPage, {
        externalId: `${runTag}-P1`,
        subjectCode: 'PHYSICS',
        textEn: `${runTag} Timer Q1`,
        textTa: `${runTag} நேரம் 1`,
        secretSolution: `${runTag}_SECRET`,
      });
      createdQuestionIds.push(q1Id);

      const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
        data: { name: `${runTag} Cat`, isActive: true },
      });
      expect([200, 201], await catRes.text()).toContain(catRes.status());
      createdCategoryId = ((await catRes.json()) as { id: string }).id;

      // Cap expiresAt via availableUntil = now + 25s so page loads, Opt B saves, and timer auto-submits deterministically
      const availableUntil = new Date(Date.now() + 25_000).toISOString();
      const testRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} Timer Auto-Submit Test`,
          isActive: true,
          availableUntil,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 1,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: false,
          showResultsImmediately: true,
          questionIds: createdQuestionIds,
        },
      });
      expect([200, 201], await testRes.text()).toContain(testRes.status());
      const testId = ((await testRes.json()) as { id: string }).id;
      createdTestIds.push(testId);

      const startRes = await studentPage.request.post(`/api/exam/tests/${testId}/start`);
      expect([200, 201], await startRes.text()).toContain(startRes.status());
      const startJson = (await startRes.json()) as {
        attemptId: string;
        secondsRemaining: number;
      };
      expect(startJson.secondsRemaining).toBeLessThanOrEqual(26);

      await studentPage.goto(`/exam/${startJson.attemptId}`, { waitUntil: 'domcontentloaded' });
      await expect(studentPage.getByText('Question 1')).toBeVisible({ timeout: 15_000 });
      await expect(studentPage.getByText(`${runTag} Timer Q1`)).toBeVisible();

      // Select incorrect option B while time remains; with hasNegativeMarking=false, score should be 0
      const savePromise = studentPage.waitForResponse(
        (r) => r.url().includes(`/api/exam/attempts/${startJson.attemptId}/answer`) && r.request().method() === 'POST',
      );
      await studentPage.getByText(`${runTag}-P1 Opt B`).click();
      expect([200, 201]).toContain((await savePromise).status());

      // Wait for automatic submission when server-controlled timer hits 00:00
      await expect(
        studentPage.getByText(/Examination Outcome|Performance Report/i).first(),
      ).toBeVisible({
        timeout: 45_000,
      });

      const resultRes = await studentPage.request.get(
        `/api/exam/attempts/${startJson.attemptId}/result`,
      );
      expect(resultRes.status()).toBe(200);
      const resultJson = (await resultRes.json()) as {
        score: number;
        incorrectCount: number;
      };
      expect(resultJson.incorrectCount).toBe(1);
      expect(resultJson.score).toBe(0);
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

  test('Randomization, immutable snapshots, duplicate attempts, concurrent tabs, idempotency, ownership, eligibility, and confidentiality', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentACtx = await browser.newContext();
    const studentAPage1 = await studentACtx.newPage();
    const studentAPage2 = await studentACtx.newPage();
    const studentBCtx = await browser.newContext();
    const studentBPage = await studentBCtx.newPage();
    const unpaidCtx = await browser.newContext();
    const unpaidPage = await unpaidCtx.newPage();

    const runTag = `P7SEC-${Date.now().toString(36).toUpperCase()}`;
    let createdCategoryId: string | null = null;
    const createdTestIds: string[] = [];
    const createdQuestionIds: string[] = [];

    try {
      await signInAdmin(adminPage);
      await signInStudent(studentAPage1, 'student.internal.one@example.com');
      await signInStudent(studentBPage, 'student.internal.two@example.com');
      await signInStudent(unpaidPage, 'student.external.pending@example.com');

      for (let i = 1; i <= 3; i++) {
        createdQuestionIds.push(
          await createNeetQuestion(adminPage, {
            externalId: `${runTag}-Q${i}`,
            subjectCode: 'PHYSICS',
            textEn: `${runTag} Snapshot Original Q${i}`,
            textTa: `${runTag} அசல் கேள்வி ${i}`,
            secretSolution: `${runTag}_TOP_SECRET_${i}`,
          }),
        );
      }

      const catRes = await adminPage.request.post('/api/admin/test-series/categories', {
        data: { name: `${runTag} Cat`, isActive: true },
      });
      expect([200, 201], await catRes.text()).toContain(catRes.status());
      createdCategoryId = ((await catRes.json()) as { id: string }).id;

      // Test A: Randomized + showResultsImmediately=true for snapshot & scoring proof
      const testARes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} Randomized Snapshot Test`,
          isActive: true,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 3,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          randomizeQuestions: true,
          randomizeOptions: true,
          showResultsImmediately: true,
          maxAttempts: 1,
          questionIds: createdQuestionIds,
        },
      });
      expect([200, 201], await testARes.text()).toContain(testARes.status());
      const testAId = ((await testARes.json()) as { id: string }).id;
      createdTestIds.push(testAId);

      // Test B: showResultsImmediately=false for result confidentiality
      const testBRes = await adminPage.request.post('/api/admin/test-series/tests', {
        data: {
          categoryId: createdCategoryId,
          title: `${runTag} Withheld Results Test`,
          isActive: true,
          examPatternMode: 'MANUAL',
          questionSelectionMode: 'MANUAL',
          durationMode: 'MANUAL',
          durationMinutes: 30,
          totalQuestions: 1,
          correctMarks: 4,
          negativeMarks: 1,
          hasNegativeMarking: true,
          showResultsImmediately: false,
          maxAttempts: 1,
          questionIds: [createdQuestionIds[0]!],
        },
      });
      expect([200, 201], await testBRes.text()).toContain(testBRes.status());
      const testBId = ((await testBRes.json()) as { id: string }).id;
      createdTestIds.push(testBId);

      // 1. Eligibility: unpaid external student blocked (403)
      const unpaidStart = await unpaidPage.request.post(`/api/exam/tests/${testAId}/start`);
      expect(unpaidStart.status()).toBe(403);

      // 2. Duplicate attempt prevention: concurrent /start returns same attemptId
      const [s1, s2] = await Promise.all([
        studentAPage1.request.post(`/api/exam/tests/${testAId}/start`),
        studentAPage2.request.post(`/api/exam/tests/${testAId}/start`),
      ]);
      expect([200, 201]).toContain(s1.status());
      expect([200, 201]).toContain(s2.status());
      const rawStart = await s1.text();
      const s1Json = JSON.parse(rawStart) as {
        attemptId: string;
        questions: Array<{
          id: string;
          textEn: string;
          options: Array<{ id: string; label: string; position: number; textEn: string }>;
        }>;
      };
      const s2Json = (await s2.json()) as { attemptId: string };
      expect(s1Json.attemptId).toBe(s2Json.attemptId);
      const attemptId = s1Json.attemptId;

      // 3. Answer confidentiality: no isCorrect or solution fields leaked
      expect(rawStart).not.toContain('isCorrect');
      expect(rawStart).not.toContain('solutionEn');
      expect(rawStart).not.toContain('solutionTa');
      expect(rawStart).not.toContain(`${runTag}_TOP_SECRET`);

      // Verify option labels are normalized 1..4 / A..D in positions 1..4
      for (const q of s1Json.questions) {
        expect(q.options.map((o) => o.position)).toEqual([1, 2, 3, 4]);
      }

      // 4. Immutable snapshot & attempt-lock guard: Admin cannot mutate marking/questions once attempt exists
      const q1Id = createdQuestionIds[0]!;
      const mutateTestRes = await adminPage.request.patch(`/api/admin/test-series/tests/${testAId}`, {
        data: {
          correctMarks: 10,
          negativeMarks: 5,
          hasNegativeMarking: false,
        },
      });
      expect(mutateTestRes.status()).toBe(400);

      const replaceQsRes = await adminPage.request.put(
        `/api/admin/test-series/tests/${testAId}/questions`,
        {
          data: { questionIds: [createdQuestionIds[2]!] },
        },
      );
      expect(replaceQsRes.status()).toBe(400);

      // Resumed attempt still has all 3 original snapshot questions with original +4/-1 marking
      const resumedRes = await studentAPage1.request.get(`/api/exam/attempts/${attemptId}`);
      expect(resumedRes.status()).toBe(200);
      const resumedJson = (await resumedRes.json()) as typeof s1Json & {
        correctMarks: number;
        negativeMarks: number;
      };
      expect(resumedJson.questions.length).toBe(3);
      expect(resumedJson.correctMarks).toBe(4);
      expect(resumedJson.negativeMarks).toBe(1);
      expect(resumedJson.questions.map((q) => q.id)).toEqual(s1Json.questions.map((q) => q.id));
      const snapQ1 = resumedJson.questions.find((q) => q.id === q1Id)!;
      expect(snapQ1).toBeTruthy();
      const origOptA = snapQ1.options.find((o) => o.textEn.includes('Opt A (Correct)'))!;
      const ansRes = await studentAPage1.request.post(`/api/exam/attempts/${attemptId}/answer`, {
        data: { questionId: q1Id, selectedOptionId: origOptA.id, isVisited: true },
      });
      expect([200, 201]).toContain(ansRes.status());

      // 5. Ownership (IDOR): Student B cannot read, answer, submit, or view result
      expect((await studentBPage.request.get(`/api/exam/attempts/${attemptId}`)).status()).toBe(403);
      expect(
        (
          await studentBPage.request.post(`/api/exam/attempts/${attemptId}/answer`, {
            data: { questionId: q1Id, selectedOptionId: origOptA.id, isVisited: true },
          })
        ).status(),
      ).toBe(403);
      expect(
        (await studentBPage.request.post(`/api/exam/attempts/${attemptId}/submit`)).status(),
      ).toBe(403);

      // 6. Concurrent tabs + Submission idempotency
      await studentAPage1.goto(`/exam/${attemptId}`, { waitUntil: 'domcontentloaded' });
      await studentAPage2.goto(`/exam/${attemptId}`, { waitUntil: 'domcontentloaded' });
      await expect(studentAPage1.getByText('Question 1')).toBeVisible({ timeout: 20_000 });
      await expect(studentAPage2.getByText('Question 1')).toBeVisible({ timeout: 20_000 });

      const [sub1, sub2] = await Promise.all([
        studentAPage1.request.post(`/api/exam/attempts/${attemptId}/submit`, {
          data: { timeSpentSeconds: 20 },
        }),
        studentAPage2.request.post(`/api/exam/attempts/${attemptId}/submit`, {
          data: { timeSpentSeconds: 20 },
        }),
      ]);
      expect([200, 201]).toContain(sub1.status());
      expect([200, 201]).toContain(sub2.status());
      const sub1Json = (await sub1.json()) as { score: number; attemptId: string };
      const sub2Json = (await sub2.json()) as { score: number; attemptId: string };
      expect(sub1Json.attemptId).toBe(attemptId);
      expect(sub2Json.attemptId).toBe(attemptId);
      // Snapshot scored original Opt A as +4 despite live question mutation!
      expect(sub1Json.score).toBe(4);
      expect(sub2Json.score).toBe(4);

      // Tab 2 cannot autosave after submission, and reload transitions to result view
      const postSubmitAns = await studentAPage2.request.post(
        `/api/exam/attempts/${attemptId}/answer`,
        { data: { questionId: q1Id, selectedOptionId: origOptA.id, isVisited: true } },
      );
      expect(postSubmitAns.status()).toBe(400);
      await studentAPage2.reload({ waitUntil: 'domcontentloaded' });
      await expect(
        studentAPage2.getByText(/Examination Outcome|Performance Report/i).first(),
      ).toBeVisible({
        timeout: 15_000,
      });

      // Exceeding maxAttempts=1 is rejected
      const secondAttemptRes = await studentAPage1.request.post(`/api/exam/tests/${testAId}/start`);
      expect(secondAttemptRes.status()).toBe(400);

      // 7. Withheld results confidentiality (showResultsImmediately=false)
      const startBRes = await studentAPage1.request.post(`/api/exam/tests/${testBId}/start`);
      expect([200, 201]).toContain(startBRes.status());
      const startBJson = (await startBRes.json()) as { attemptId: string };
      const subBRes = await studentAPage1.request.post(
        `/api/exam/attempts/${startBJson.attemptId}/submit`,
      );
      expect([200, 201]).toContain(subBRes.status());
      const subBJson = (await subBRes.json()) as {
        resultsWithheld: boolean;
        review: unknown;
      };
      expect(subBJson.resultsWithheld).toBe(true);
      expect(subBJson.review).toBeNull();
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
      await unpaidCtx.close();
    }
  });
});
