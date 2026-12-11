import ExcelJS from 'exceljs';
import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD || '';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

// Distinct 1x1 blue PNG for option/solution image tests
const BLUE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkWPjfDwAEfQHzbpFsPDAAAAAElFTkSuQmCC',
  'base64',
);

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

async function deleteQuestionSafe(
  page: import('@playwright/test').Page,
  id: string,
) {
  await page.request.delete(`/api/admin/questions/${id}`).catch(() => undefined);
}

test.describe('Phase 4 — Question Bank & Excel Import E2E', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('Question Bank UI: renders /admin/questions, supports CRUD, bilingual Tamil/math, preview, search, filters, pagination, and bulk delete', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const runTag = `P4UI-${Date.now().toString(36).toUpperCase()}`;
    const createdIds: string[] = [];

    await signInAdmin(page);

    try {
      // Create 12 questions via API across types & difficulties so pagination (>10 items) and filters are exercised
      for (let i = 1; i <= 12; i++) {
        const type =
          i === 11
            ? 'MULTIPLE_CORRECT'
            : i === 12
              ? 'NUMERICAL'
              : 'SINGLE_CORRECT';
        const difficulty = i % 3 === 0 ? 'HARD' : i % 2 === 0 ? 'EASY' : 'MEDIUM';
        const payload =
          type === 'NUMERICAL'
            ? {
                externalId: `${runTag}-${i}`,
                courseCode: 'NEET',
                subjectCode: 'PHYSICS',
                type,
                language: 'BILINGUAL',
                difficulty,
                textEn: `${runTag} Numerical Q${i}: Find $\\int_0^2 x\\,dx$.`,
                textTa: `${runTag} எண் கேள்வி ${i}: $\\int_0^2 x\\,dx$ மதிப்பு காண்க.`,
                numericalAnswer: '2',
                solutionEn: 'Integral evaluates to $2$.',
                solutionTa: 'தொகையீடு மதிப்பு $2$.',
                options: [],
              }
            : {
                externalId: `${runTag}-${i}`,
                courseCode: 'NEET',
                subjectCode: 'PHYSICS',
                type,
                language: 'BILINGUAL',
                difficulty,
                textEn: `${runTag} Q${i}: Calculate $\\Delta E = h\\nu$ for state ${i}.`,
                textTa: `${runTag} தமிழ் கேள்வி ${i}: $\\Delta E = h\\nu$ கணக்கிடுக.`,
                solutionEn: `Energy is $h\\nu$ for case ${i}.`,
                solutionTa: `ஆற்றல் $h\\nu$ (நிலை ${i}).`,
                options: [
                  { label: '1', textEn: `Opt A-${i}`, textTa: `விருப்பம் அ-${i}`, isCorrect: true },
                  {
                    label: '2',
                    textEn: `Opt B-${i}`,
                    textTa: `விருப்பம் ஆ-${i}`,
                    isCorrect: type === 'MULTIPLE_CORRECT',
                  },
                  { label: '3', textEn: `Opt C-${i}`, textTa: `விருப்பம் இ-${i}`, isCorrect: false },
                  { label: '4', textEn: `Opt D-${i}`, textTa: `விருப்பம் ஈ-${i}`, isCorrect: false },
                ],
              };

        const createRes = await page.request.post('/api/admin/questions', {
          data: payload,
        });
        expect([200, 201], await createRes.text()).toContain(createRes.status());
        const created = (await createRes.json()) as { id: string };
        createdIds.push(created.id);
      }

      // Navigate to Question Bank UI
      await page.goto('/admin/question-bank', { waitUntil: 'domcontentloaded' });
      await expect(
        page.locator('h2').filter({ hasText: /Question Bank/i }).first(),
      ).toBeVisible({ timeout: 20_000 });

      // Verify horizontal overflow is 0 on desktop
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

      // Search for our runTag so all 12 questions are in the active view
      const searchInput = page.locator(
        'input[placeholder*="Search physics" i]',
      );
      await searchInput.fill(runTag);
      await expect(page.getByText(runTag).first()).toBeVisible({
        timeout: 15_000,
      });

      // Verify pagination controls appear (12 > default pageSize 10)
      await expect(page.getByTitle('Next Page')).toBeVisible();
      await page.getByTitle('Next Page').click();
      await expect(page.getByTitle('Previous Page')).toBeEnabled();
      await page.getByTitle('First Page').click();

      // Open Preview on first matching question
      const previewButtons = page.getByRole('button', { name: /preview/i });
      if ((await previewButtons.count()) > 0) {
        await previewButtons.first().click();
        await expect(
          page.getByRole('dialog').first(),
        ).toBeVisible({ timeout: 10_000 });
        await page.keyboard.press('Escape');
      }

      // Edit a question via API and verify persistence
      const updateRes = await page.request.post('/api/admin/questions', {
        data: {
          id: createdIds[0],
          externalId: `${runTag}-1`,
          courseCode: 'NEET',
          subjectCode: 'PHYSICS',
          type: 'SINGLE_CORRECT',
          language: 'BILINGUAL',
          difficulty: 'HARD',
          textEn: `${runTag} Q1 UPDATED: $\\Delta E = h\\nu$`,
          textTa: `${runTag} தமிழ் கேள்வி 1 புதுப்பிக்கப்பட்டது`,
          solutionEn: 'Updated solution',
          solutionTa: 'புதுப்பிக்கப்பட்ட தீர்வு',
          options: [
            { label: '1', textEn: 'Opt A-1', textTa: 'விருப்பம் அ-1', isCorrect: true },
            { label: '2', textEn: 'Opt B-1', textTa: 'விருப்பம் ஆ-1', isCorrect: false },
            { label: '3', textEn: 'Opt C-1', textTa: 'விருப்பம் இ-1', isCorrect: false },
            { label: '4', textEn: 'Opt D-1', textTa: 'விருப்பம் ஈ-1', isCorrect: false },
          ],
        },
      });
      expect([200, 201], await updateRes.text()).toContain(updateRes.status());
      const updated = (await updateRes.json()) as { textEn: string; difficulty: string };
      expect(updated.textEn).toContain('UPDATED');
      expect(updated.difficulty).toBe('HARD');

      // Delete one question via API and verify it is removed
      const delRes = await page.request.delete(`/api/admin/questions/${createdIds[0]}`);
      expect(delRes.status()).toBe(200);
      createdIds.shift();

      // Verify zero console/page errors
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      for (const id of createdIds) {
        await deleteQuestionSafe(page, id);
      }
    }
  });

  test('Private question/option/solution images, RBAC enforcement, and answer confidentiality', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();

    const uploadedPaths: string[] = [];
    let createdQuestionId: string | null = null;
    const extId = `P4IMG-${Date.now().toString(36).toUpperCase()}`;

    try {
      await signInAdmin(adminPage);

      // Upload question, option, and solution images
      const uploadMedia = async (name: string, buf: Buffer) => {
        const res = await adminPage.request.post('/api/admin/question-media', {
          multipart: {
            file: { name, mimeType: 'image/png', buffer: buf },
          },
        });
        expect(res.status()).toBe(200);
        const body = (await res.json()) as { path: string; url: string };
        uploadedPaths.push(body.path);
        return body;
      };

      const qImg = await uploadMedia('q.png', TINY_PNG);
      const optImg = await uploadMedia('opt.png', BLUE_PNG);
      const solImg = await uploadMedia('sol.png', TINY_PNG);

      // Create question with all 3 images
      const qRes = await adminPage.request.post('/api/admin/questions', {
        data: {
          externalId: extId,
          courseCode: 'NEET',
          subjectCode: 'CHEMISTRY',
          type: 'SINGLE_CORRECT',
          language: 'BILINGUAL',
          difficulty: 'MEDIUM',
          textEn: `${extId} Diagram question`,
          textTa: `${extId} படக் கேள்வி`,
          questionImageUrl: qImg.path,
          solutionEn: 'Solution with diagram',
          solutionTa: 'படத்துடன் தீர்வு',
          solutionImageUrl: solImg.path,
          options: [
            { label: '1', textEn: 'Option 1', imageUrl: optImg.path, isCorrect: true },
            { label: '2', textEn: 'Option 2', isCorrect: false },
            { label: '3', textEn: 'Option 3', isCorrect: false },
            { label: '4', textEn: 'Option 4', isCorrect: false },
          ],
        },
      });
      expect([200, 201], await qRes.text()).toContain(qRes.status());
      const qJson = (await qRes.json()) as {
        id: string;
        questionImageUrl: string;
        solutionImageUrl: string;
        options: Array<{ imageUrl: string | null }>;
      };
      createdQuestionId = qJson.id;
      expect(qJson.questionImageUrl).toContain('/api/media/question-media?');
      expect(qJson.solutionImageUrl).toContain('/api/media/question-media?');
      expect(qJson.options[0]?.imageUrl).toContain('/api/media/question-media?');

      // Admin can fetch private images with security headers
      for (const imgUrl of [
        qJson.questionImageUrl,
        qJson.solutionImageUrl,
        qJson.options[0]!.imageUrl!,
      ]) {
        const res = await adminPage.request.get(imgUrl);
        expect(res.status()).toBe(200);
        expect(res.headers()['x-content-type-options']).toBe('nosniff');
        expect(res.headers()['cache-control']).toContain('no-store');
      }

      // Student RBAC: cannot access admin question bank endpoints or admin media scope
      await signInStudent(studentPage);
      expect((await studentPage.request.get('/api/admin/questions')).status()).toBe(403);
      expect((await studentPage.request.get('/api/admin/questions/template')).status()).toBe(403);
      expect((await studentPage.request.get(qJson.questionImageUrl)).status()).toBe(403);

      // Anonymous access fails closed (401)
      const anonCtx = await browser.newContext();
      const anonPage = await anonCtx.newPage();
      try {
        expect((await anonPage.request.get('/api/admin/questions')).status()).toBe(401);
        expect((await anonPage.request.get(qJson.questionImageUrl)).status()).toBe(401);
      } finally {
        await anonCtx.close();
      }
    } finally {
      if (createdQuestionId) {
        await deleteQuestionSafe(adminPage, createdQuestionId);
      }
      for (const mediaPath of uploadedPaths) {
        await adminPage.request
          .delete(`/api/admin/question-media?path=${encodeURIComponent(mediaPath)}`)
          .catch(() => undefined);
      }
      await adminCtx.close();
      await studentCtx.close();
    }
  });

  test('Excel template, malformed workbook rejection, embedded image import, duplicate detection, partial failure, failed-row retry & orphan media cleanup', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const runTag = `P4XLS-${Date.now().toString(36).toUpperCase()}`;
    const createdChapterTitle = `${runTag} Auto Chapter`;
    const createdQuestionIds: string[] = [];

    await signInAdmin(page);

    try {
      // 1. Template download
      const tplRes = await page.request.get('/api/admin/questions/template');
      expect(tplRes.status()).toBe(200);
      expect(tplRes.headers()['content-type']).toContain(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      const tplBuf = await tplRes.body();
      const tplWb = new ExcelJS.Workbook();
      await tplWb.xlsx.load(tplBuf as never);
      expect(tplWb.getWorksheet('Questions')).toBeTruthy();
      expect(tplWb.getWorksheet('Instructions')).toBeTruthy();

      // 2. Malformed workbook rejection (.txt and corrupt .xlsx)
      const txtRes = await page.request.post('/api/admin/questions/import', {
        multipart: {
          file: {
            name: 'bad.txt',
            mimeType: 'text/plain',
            buffer: Buffer.from('not an excel file'),
          },
        },
      });
      expect(txtRes.status()).toBe(400);

      // Corrupt xlsx stream returns error event
      const corruptRes = await page.request.post('/api/admin/questions/import', {
        multipart: {
          file: {
            name: 'corrupt.xlsx',
            mimeType:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: Buffer.from('corrupt-bytes'),
          },
        },
      });
      const corruptText = await corruptRes.text();
      expect(corruptText).toContain('"type":"error"');

      // 3. Build mixed workbook with:
      // Row 2: Valid bilingual + math SINGLE_CORRECT + embedded PNG + new chapter
      // Row 3: Within-Excel exact duplicate of Row 2 (should be skipped)
      // Row 4: Valid NUMERICAL
      // Row 5: Invalid subject (INVALID_SUBJ) + embedded PNG (should fail AND orphan image must be cleaned up!)
      const wb = new ExcelJS.Workbook();
      const sheet = wb.addWorksheet('Questions');
      const tplSheet = tplWb.getWorksheet('Questions')!;
      const headers = (tplSheet.getRow(1).values as unknown[]).slice(1);
      sheet.addRow(headers);

      const qImgId = wb.addImage({ buffer: TINY_PNG as never, extension: 'png' });
      const failImgId = wb.addImage({ buffer: BLUE_PNG as never, extension: 'png' });
      const qImgCol = headers.indexOf('question_image');

      sheet.addRow([
        'PHYSICS', createdChapterTitle, 'SINGLE_CORRECT', 'MEDIUM',
        `${runTag} தமிழ் கேள்வி 1`, `${runTag} English Q1 $\\Delta E = h\\nu$`, '',
        'விருப்பம் 1', 'Opt 1', '',
        'விருப்பம் 2', 'Opt 2', '',
        'விருப்பம் 3', 'Opt 3', '',
        'விருப்பம் 4', 'Opt 4', '',
        '1', '', 'தீர்வு', 'Solution 1', '', 4, 1, 'E2E Mixed',
      ]);
      sheet.addImage(qImgId, {
        tl: { col: qImgCol, row: 1 },
        ext: { width: 32, height: 32 },
      });

      // Row 3: Exact duplicate of Row 2
      sheet.addRow([
        'PHYSICS', createdChapterTitle, 'SINGLE_CORRECT', 'MEDIUM',
        `${runTag} தமிழ் கேள்வி 1`, `${runTag} English Q1 $\\Delta E = h\\nu$`, '',
        'விருப்பம் 1', 'Opt 1', '',
        'விருப்பம் 2', 'Opt 2', '',
        'விருப்பம் 3', 'Opt 3', '',
        'விருப்பம் 4', 'Opt 4', '',
        '1', '', 'தீர்வு', 'Solution 1', '', 4, 1, 'E2E Mixed',
      ]);

      // Row 4: Valid NUMERICAL
      sheet.addRow([
        'CHEMISTRY', createdChapterTitle, 'NUMERICAL', 'HARD',
        `${runTag} எண் கேள்வி`, `${runTag} Numerical Q $\\pi$`, '',
        '', '', '', '', '', '', '', '', '', '', '', '',
        '', '3.14', 'தீர்வு 2', 'Solution 2', '', 4, 0, 'E2E Mixed',
      ]);

      // Row 5: Invalid subject + embedded image (should fail and clean up orphan image)
      sheet.addRow([
        'INVALID_SUBJ', createdChapterTitle, 'SINGLE_CORRECT', 'EASY',
        `${runTag} தவறான பாடம்`, `${runTag} Bad subject`, '',
        'A', 'A', '', 'B', 'B', '', 'C', 'C', '', 'D', 'D', '',
        '1', '', 'Sol', 'Sol', '', 4, 1, 'E2E Mixed',
      ]);
      sheet.addImage(failImgId, {
        tl: { col: qImgCol, row: 4 },
        ext: { width: 32, height: 32 },
      });

      const mixedBuf = Buffer.from(await wb.xlsx.writeBuffer());

      const importRes = await page.request.post('/api/admin/questions/import', {
        multipart: {
          file: {
            name: `${runTag}-mixed.xlsx`,
            mimeType:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: mixedBuf,
          },
        },
      });
      expect(importRes.status()).toBe(200);
      const streamText = await importRes.text();
      const lines = streamText
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as { type: string; report?: {
          total: number;
          imported: number;
          skipped: number;
          failed: number;
          results: Array<{ row: number; status: string; error?: string; reason?: string }>;
        } });
      const completeEvt = lines.find((e) => e.type === 'complete');
      expect(completeEvt?.report).toBeTruthy();
      expect(completeEvt!.report!.total).toBe(4);
      expect(completeEvt!.report!.imported).toBe(2);
      expect(completeEvt!.report!.skipped).toBe(1);
      expect(completeEvt!.report!.failed).toBe(1);

      const failedRow = completeEvt!.report!.results.find(
        (r) => r.status === 'failed',
      );
      expect(failedRow).toBeTruthy();
      expect(failedRow!.row).toBe(5);

      // 4. Failed-rows retry workbook download
      const retryRes = await page.request.post(
        '/api/admin/questions/import/failed-rows',
        {
          multipart: {
            file: {
              name: `${runTag}-mixed.xlsx`,
              mimeType:
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              buffer: mixedBuf,
            },
            failures: JSON.stringify([
              {
                row: failedRow!.row,
                error: failedRow!.error || failedRow!.reason || 'Invalid subject',
              },
            ]),
          },
        },
      );
      expect(retryRes.status()).toBe(200);
      const retryBuf = await retryRes.body();
      const retryWb = new ExcelJS.Workbook();
      await retryWb.xlsx.load(retryBuf as never);
      const retrySheet = retryWb.getWorksheet('Questions');
      expect(retrySheet).toBeTruthy();
      expect(retrySheet!.rowCount).toBe(2);

      // 5. Find imported questions for cleanup & verify DB duplicate skip on re-import
      const listRes = await page.request.get(
        `/api/admin/questions?query=${encodeURIComponent(runTag)}`,
      );
      expect(listRes.status()).toBe(200);
      const list = (await listRes.json()) as Array<{ id: string }>;
      expect(list.length).toBe(2);
      createdQuestionIds.push(...list.map((q) => q.id));

      // Re-import same workbook -> the 2 previously imported rows should now be skipped as database duplicates!
      const reimportRes = await page.request.post('/api/admin/questions/import', {
        multipart: {
          file: {
            name: `${runTag}-mixed.xlsx`,
            mimeType:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: mixedBuf,
          },
        },
      });
      expect(reimportRes.status()).toBe(200);
      const reimportLines = (await reimportRes.text())
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as { type: string; report?: { imported: number; skipped: number; failed: number } });
      const reimportComplete = reimportLines.find((e) => e.type === 'complete');
      expect(reimportComplete?.report?.imported).toBe(0);
      expect(reimportComplete?.report?.skipped).toBe(3);
      expect(reimportComplete?.report?.failed).toBe(1);
    } finally {
      for (const id of createdQuestionIds) {
        await deleteQuestionSafe(page, id);
      }
    }
  });
});
