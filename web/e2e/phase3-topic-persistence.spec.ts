import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD;
const API_BASE = 'http://localhost:4001';

async function getSupabaseAccessToken(email: string): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey || !TEST_PASSWORD) {
    throw new Error('Supabase env vars and E2E_TEST_ACCOUNT_PASSWORD are required');
  }
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password: TEST_PASSWORD }),
  });
  if (!response.ok) {
    throw new Error(`Supabase token fetch failed for ${email}: ${response.status}`);
  }
  const payload = (await response.json()) as { access_token: string };
  return payload.access_token;
}

async function signInAsAdmin(page: import('@playwright/test').Page, email: string) {
  await page.goto('/administration', { waitUntil: 'domcontentloaded' });
  const emailInput = page.locator('input[type="email"]');
  const passwordInput = page.locator('input[type="password"]');
  const submitButton = page.locator('button[type="submit"]');

  await emailInput.fill(email);
  await passwordInput.fill(TEST_PASSWORD!);
  await expect(submitButton).toBeEnabled({ timeout: 15_000 });
  await submitButton.click();
  await page.waitForURL(/\/admin(?:\/|$)/, { timeout: 30_000 });
}

test.describe('Phase 3.2 — Chapter Topic Persistence', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('persists create, edit, coverage toggle, reorder, and delete across Admin A & Admin B, resists localStorage clear, and enforces RBAC/validation', async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);

    const adminAToken = await getSupabaseAccessToken('admin.primary@example.com');
    const studentToken = await getSupabaseAccessToken('student.internal.one@example.com');

    const catalogRes = await request.get(`${API_BASE}/api/admin/catalog`, {
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(catalogRes.status()).toBe(200);
    const catalog = (await catalogRes.json()) as Array<{
      id: string;
      code: string;
      courseSubjects: Array<{
        id: string;
        subject: { id: string; code: string; name: string };
      }>;
    }>;
    const neetCourse = catalog.find((c) => c.code === 'NEET');
    expect(neetCourse).toBeTruthy();

    const uniqueSuffix = Date.now().toString(36).toUpperCase();
    const subjectCode = `P32T_${uniqueSuffix}`;
    const subjectName = `Topic Test Subject ${uniqueSuffix}`;
    const chapterTitle = `Topic Test Chapter ${uniqueSuffix}`;
    const topic1Title = `Topic Alpha ${uniqueSuffix}`;
    const topic1Edited = `Topic Alpha Edited ${uniqueSuffix}`;
    const topic2Title = `Topic Beta ${uniqueSuffix}`;

    let createdCourseSubjectId: string | null = null;
    let createdChapterId: string | null = null;

    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      // Provision isolated subject + chapter for this test via API
      const csRes = await request.post(
        `${API_BASE}/api/admin/courses/${neetCourse!.id}/subjects`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { code: subjectCode, name: subjectName, isActive: true },
        },
      );
      expect([200, 201]).toContain(csRes.status());
      const csBody = (await csRes.json()) as { id: string };
      createdCourseSubjectId = csBody.id;

      const chRes = await request.post(
        `${API_BASE}/api/admin/course-subjects/${createdCourseSubjectId}/chapters`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { title: chapterTitle, isActive: true },
        },
      );
      expect([200, 201]).toContain(chRes.status());
      const chBody = (await chRes.json()) as { id: string };
      createdChapterId = chBody.id;

      // 1. Admin A opens /admin/courses, selects the new subject, and opens TopicManagementDialog
      await signInAsAdmin(pageA, 'admin.primary@example.com');
      await pageA.goto('/admin/courses', { waitUntil: 'domcontentloaded' });
      await expect(pageA.getByText(subjectName).locator('visible=true').first()).toBeVisible({ timeout: 20_000 });
      await pageA.getByText(subjectName).locator('visible=true').first().click();

      const chapterRowA = pageA.locator('tr', { hasText: chapterTitle });
      await expect(chapterRowA).toBeVisible({ timeout: 15_000 });
      await chapterRowA.getByRole('button', { name: /topics|manage/i }).click();

      const dialogA = pageA.getByRole('dialog');
      await expect(dialogA).toBeVisible({ timeout: 10_000 });
      await expect(
        dialogA.getByText(/pending the ChapterTopic database migration/i),
      ).toHaveCount(0);

      // 2. Admin A creates two topics
      await dialogA.getByRole('button', { name: /add topic/i }).click();
      await dialogA.getByPlaceholder(/Enter topic name/i).fill(topic1Title);
      await dialogA.getByRole('button', { name: /save topic/i }).click();
      await expect(dialogA.getByText(topic1Title)).toBeVisible({ timeout: 10_000 });

      await dialogA.getByRole('button', { name: /add topic/i }).click();
      await dialogA.getByPlaceholder(/Enter topic name/i).fill(topic2Title);
      await dialogA.getByRole('button', { name: /save topic/i }).click();
      await expect(dialogA.getByText(topic2Title)).toBeVisible({ timeout: 10_000 });

      // 3. Admin A edits topic 1 title
      await dialogA.getByTitle('Edit Topic Name').first().click();
      const editInput = dialogA.locator('input[type="text"]').last();
      await editInput.fill(topic1Edited);
      await dialogA.getByRole('button', { name: /^save$/i }).click();
      await expect(dialogA.getByText(topic1Edited)).toBeVisible({ timeout: 10_000 });

      // 4. Admin A toggles coverage status on topic 1 (Covered -> Pending Coverage)
      await dialogA.getByTitle('Toggle syllabus coverage status').first().click();
      await expect(dialogA.getByText('Pending Coverage')).toBeVisible({
        timeout: 10_000,
      });

      // 5. Admin A reorders topic 2 up so order becomes [topic2Title, topic1Edited]
      await dialogA.getByTitle('Move Up').nth(1).click();
      await expect(dialogA.locator('p.truncate').first()).toHaveText(topic2Title, {
        timeout: 10_000,
      });

      // 6. Admin B signs in and verifies persistence, then clears localStorage and reloads
      await signInAsAdmin(pageB, 'admin.secondary@example.com');
      await pageB.goto('/admin/courses', { waitUntil: 'domcontentloaded' });
      await expect(pageB.getByText(subjectName).locator('visible=true').first()).toBeVisible({ timeout: 20_000 });
      await pageB.getByText(subjectName).locator('visible=true').first().click();

      const chapterRowB = pageB.locator('tr', { hasText: chapterTitle });
      await expect(chapterRowB).toBeVisible({ timeout: 15_000 });
      await chapterRowB.getByRole('button', { name: /topics|manage/i }).click();

      const dialogB = pageB.getByRole('dialog');
      await expect(dialogB.locator('p.truncate').nth(0)).toHaveText(topic2Title, {
        timeout: 10_000,
      });
      await expect(dialogB.locator('p.truncate').nth(1)).toHaveText(topic1Edited);
      await expect(dialogB.getByText('Pending Coverage')).toBeVisible();

      // Clear localStorage and reload Admin B
      await pageB.evaluate(() => localStorage.clear());
      await pageB.reload({ waitUntil: 'domcontentloaded' });
      await expect(pageB.getByText(subjectName).locator('visible=true').first()).toBeVisible({ timeout: 20_000 });
      await pageB.getByText(subjectName).locator('visible=true').first().click();
      await pageB
        .locator('tr', { hasText: chapterTitle })
        .getByRole('button', { name: /topics|manage/i })
        .click();
      await expect(pageB.getByRole('dialog').locator('p.truncate').nth(0)).toHaveText(
        topic2Title,
        { timeout: 10_000 },
      );

      // 7. Admin A deletes topic 2 and Admin B verifies deletion after reload
      await dialogA.getByTitle('Delete Topic').first().click();
      await expect(dialogA.getByText(topic2Title)).toHaveCount(0, { timeout: 10_000 });

      await pageB.reload({ waitUntil: 'domcontentloaded' });
      await expect(pageB.getByText(subjectName).locator('visible=true').first()).toBeVisible({ timeout: 20_000 });
      await pageB.getByText(subjectName).locator('visible=true').first().click();
      await pageB
        .locator('tr', { hasText: chapterTitle })
        .getByRole('button', { name: /topics|manage/i })
        .click();
      await expect(pageB.getByRole('dialog').getByText(topic2Title)).toHaveCount(0, {
        timeout: 10_000,
      });
      await expect(pageB.getByRole('dialog').getByText(topic1Edited)).toBeVisible();

      // 8. RBAC & API validation checks
      const unauthRes = await request.get(
        `${API_BASE}/api/admin/chapters/${createdChapterId}/topics`,
      );
      expect(unauthRes.status()).toBe(401);

      const studentRes = await request.post(
        `${API_BASE}/api/admin/chapters/${createdChapterId}/topics`,
        {
          headers: { Authorization: `Bearer ${studentToken}` },
          data: { title: 'Unauthorized Topic' },
        },
      );
      expect(studentRes.status()).toBe(403);

      const badUuidRes = await request.get(
        `${API_BASE}/api/admin/chapters/not-a-uuid/topics`,
        { headers: { Authorization: `Bearer ${adminAToken}` } },
      );
      expect(badUuidRes.status()).toBe(400);

      const dupRes = await request.post(
        `${API_BASE}/api/admin/chapters/${createdChapterId}/topics`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { title: topic1Edited.toLowerCase() },
        },
      );
      expect(dupRes.status()).toBe(409);

      const badReorderRes = await request.patch(
        `${API_BASE}/api/admin/chapters/${createdChapterId}/topics/reorder`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { orderedIds: ['00000000-0000-4000-8000-000000000099'] },
        },
      );
      expect(badReorderRes.status()).toBe(400);
    } finally {
      if (createdChapterId) {
        await request
          .delete(`${API_BASE}/api/admin/chapters/${createdChapterId}`, {
            headers: { Authorization: `Bearer ${adminAToken}` },
          })
          .catch(() => undefined);
      }
      if (createdCourseSubjectId) {
        await request
          .delete(
            `${API_BASE}/api/admin/course-subjects/${createdCourseSubjectId}`,
            { headers: { Authorization: `Bearer ${adminAToken}` } },
          )
          .catch(() => undefined);
      }
      await contextA.close();
      await contextB.close();
    }
  });
});
