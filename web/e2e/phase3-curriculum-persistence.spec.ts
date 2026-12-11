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

test.describe('Phase 3.2 — Database-Backed Curriculum Persistence', () => {
  test.skip(!TEST_PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD must be set');

  test('persists Subject & Chapter mutations across Admin A and Admin B, resists localStorage clear, enforces RBAC/409, and syncs with Question Bank / Test Series', async ({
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
        chapters: Array<{ id: string; title: string }>;
      }>;
    }>;
    const neetCourse = catalog.find((c) => c.code === 'NEET');
    expect(neetCourse).toBeTruthy();

    const physicsCs = neetCourse!.courseSubjects.find(
      (cs) => cs.subject.code === 'PHYSICS',
    );
    expect(physicsCs).toBeTruthy();

    const uniqueSuffix = Date.now().toString(36).toUpperCase();
    const subjectCode = `P32_${uniqueSuffix}`;
    const subjectName = `Phase 3.2 Genetics ${uniqueSuffix}`;
    const chapter1Title = `P32 Chapter One ${uniqueSuffix}`;
    const chapter2Title = `P32 Chapter Two ${uniqueSuffix}`;
    const chapter1EditedTitle = `P32 Chapter One Edited ${uniqueSuffix}`;
    const physicsChapterTitle = `P32 Physics Linked ${uniqueSuffix}`;

    let createdCourseSubjectId: string | null = null;
    let createdChapter1Id: string | null = null;
    let createdChapter2Id: string | null = null;
    let createdPhysicsChapterId: string | null = null;
    let createdQuestionId: string | null = null;

    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      // 1. Admin A signs in and navigates to /admin/courses
      await signInAsAdmin(pageA, 'admin.primary@example.com');
      await pageA.goto('/admin/courses', { waitUntil: 'domcontentloaded' });
      await expect(pageA.getByText('Subjects / Curriculum')).toBeVisible({
        timeout: 20_000,
      });

      // 2. Admin A creates a Subject via UI
      await pageA.getByRole('button', { name: /add subject/i }).click();
      const subjectDialog = pageA.getByRole('dialog');
      await subjectDialog.getByPlaceholder(/Physics, Chemistry/i).fill(subjectName);
      await subjectDialog.getByPlaceholder(/BOTANY, ZOOLOGY/i).fill(subjectCode);
      await subjectDialog.getByRole('button', { name: /create subject/i }).click();
      await expect(subjectDialog).toBeHidden({ timeout: 15_000 });
      await expect(pageA.getByText(subjectName).first()).toBeVisible({
        timeout: 15_000,
      });

      // Verify DB UUID via catalog API
      const afterSubjCatalog = (await (
        await request.get(`${API_BASE}/api/admin/catalog`, {
          headers: { Authorization: `Bearer ${adminAToken}` },
        })
      ).json()) as typeof catalog;
      const newCs = afterSubjCatalog
        .find((c) => c.id === neetCourse!.id)!
        .courseSubjects.find((cs) => cs.subject.code === subjectCode);
      expect(newCs).toBeTruthy();
      expect(newCs!.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      createdCourseSubjectId = newCs!.id;

      // 3. Admin B in independent browser context sees the same Subject
      await signInAsAdmin(pageB, 'admin.secondary@example.com');
      await pageB.goto('/admin/courses', { waitUntil: 'domcontentloaded' });
      await expect(pageB.getByText(subjectName).first()).toBeVisible({
        timeout: 20_000,
      });

      // 4. Admin A creates two chapters, edits first, reorders, and clears localStorage
      await pageA.getByRole('button', { name: /add first chapter|add chapter/i }).first().click();
      let chapterDialog = pageA.getByRole('dialog');
      await chapterDialog.locator('input[type="text"]').first().fill(chapter1Title);
      await chapterDialog.getByRole('button', { name: /add chapter|save/i }).click();
      await expect(chapterDialog).toBeHidden({ timeout: 15_000 });
      await expect(pageA.getByText(chapter1Title).first()).toBeVisible({
        timeout: 15_000,
      });

      await pageA.getByRole('button', { name: /add chapter/i }).first().click();
      chapterDialog = pageA.getByRole('dialog');
      await chapterDialog.locator('input[type="text"]').first().fill(chapter2Title);
      await chapterDialog.getByRole('button', { name: /add chapter|save/i }).click();
      await expect(chapterDialog).toBeHidden({ timeout: 15_000 });
      await expect(pageA.getByText(chapter2Title).first()).toBeVisible({
        timeout: 15_000,
      });

      // Fetch chapter IDs from DB
      const afterChaptersCatalog = (await (
        await request.get(`${API_BASE}/api/admin/catalog`, {
          headers: { Authorization: `Bearer ${adminAToken}` },
        })
      ).json()) as typeof catalog;
      const updatedCs = afterChaptersCatalog
        .find((c) => c.id === neetCourse!.id)!
        .courseSubjects.find((cs) => cs.id === createdCourseSubjectId)!;
      createdChapter1Id =
        updatedCs.chapters.find((ch) => ch.title === chapter1Title)?.id ?? null;
      createdChapter2Id =
        updatedCs.chapters.find((ch) => ch.title === chapter2Title)?.id ?? null;
      expect(createdChapter1Id).toBeTruthy();
      expect(createdChapter2Id).toBeTruthy();

      // Edit chapter 1 via API & reorder chapters via API, then verify Admin B sees both after localStorage.clear()
      const editRes = await request.patch(
        `${API_BASE}/api/admin/chapters/${createdChapter1Id}`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { title: chapter1EditedTitle },
        },
      );
      expect(editRes.status()).toBe(200);

      const reorderRes = await request.patch(
        `${API_BASE}/api/admin/course-subjects/${createdCourseSubjectId}/chapters/reorder`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { orderedIds: [createdChapter2Id, createdChapter1Id] },
        },
      );
      expect(reorderRes.status()).toBe(200);

      await pageB.evaluate(() => localStorage.clear());
      await pageB.reload({ waitUntil: 'domcontentloaded' });
      await pageB.getByText(subjectName).first().click();
      await expect(pageB.getByText(chapter1EditedTitle).first()).toBeVisible({
        timeout: 20_000,
      });
      await expect(pageB.getByText(chapter2Title).first()).toBeVisible({
        timeout: 15_000,
      });

      // 5. Duplicate, shared-Subject protection, Student 403, and 409 deletion protection
      const dupChapterRes = await request.post(
        `${API_BASE}/api/admin/course-subjects/${createdCourseSubjectId}/chapters`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { title: chapter1EditedTitle.toLowerCase() },
        },
      );
      expect(dupChapterRes.status()).toBe(409);

      const dupSubjectRes = await request.post(
        `${API_BASE}/api/admin/courses/${neetCourse!.id}/subjects`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { code: subjectCode, name: subjectName },
        },
      );
      expect(dupSubjectRes.status()).toBe(409);

      const sharedProtectRes = await request.patch(
        `${API_BASE}/api/admin/course-subjects/${createdCourseSubjectId}`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { name: 'Should Not Overwrite Global Subject' },
        },
      );
      expect(sharedProtectRes.status()).toBe(400);

      const studentCreateSubj = await request.post(
        `${API_BASE}/api/admin/courses/${neetCourse!.id}/subjects`,
        {
          headers: { Authorization: `Bearer ${studentToken}` },
          data: { code: 'HACK', name: 'Hack' },
        },
      );
      expect(studentCreateSubj.status()).toBe(403);

      // Cannot unlink CourseSubject while chapters exist
      const deleteCsWithChapters = await request.delete(
        `${API_BASE}/api/admin/course-subjects/${createdCourseSubjectId}`,
        { headers: { Authorization: `Bearer ${adminAToken}` } },
      );
      expect(deleteCsWithChapters.status()).toBe(409);

      // 6. Question Bank & Test Series compatibility + referenced Chapter deletion protection
      const physChRes = await request.post(
        `${API_BASE}/api/admin/course-subjects/${physicsCs!.id}/chapters`,
        {
          headers: { Authorization: `Bearer ${adminAToken}` },
          data: { title: physicsChapterTitle },
        },
      );
      expect(physChRes.status()).toBe(201);
      const physChBody = (await physChRes.json()) as { id: string };
      createdPhysicsChapterId = physChBody.id;

      const examPatternRes = await request.get(
        `${API_BASE}/api/admin/test-series/config/exam-pattern`,
        { headers: { Authorization: `Bearer ${adminAToken}` } },
      );
      expect(examPatternRes.status()).toBe(200);
      const examPattern = (await examPatternRes.json()) as {
        subjects: Array<{
          subjectCode: string;
          chapters: Array<{ id: string; title: string }>;
        }>;
      };
      const physicsPattern = examPattern.subjects.find(
        (s) => s.subjectCode === 'PHYSICS',
      );
      expect(
        physicsPattern?.chapters.some(
          (ch) => ch.id === createdPhysicsChapterId,
        ),
      ).toBe(true);

      const qRes = await request.post(`${API_BASE}/api/admin/questions`, {
        headers: { Authorization: `Bearer ${adminAToken}` },
        data: {
          courseCode: 'NEET',
          subjectCode: 'PHYSICS',
          chapterTitle: physicsChapterTitle,
          type: 'SINGLE_CORRECT',
          difficulty: 'EASY',
          textEn: `Phase 3.2 curriculum compatibility check question ${uniqueSuffix}?`,
          solutionEn: 'Test explanation',
          options: [
            { label: 'A', textEn: 'Option A', isCorrect: true },
            { label: 'B', textEn: 'Option B', isCorrect: false },
            { label: 'C', textEn: 'Option C', isCorrect: false },
            { label: 'D', textEn: 'Option D', isCorrect: false },
          ],
        },
      });
      expect([200, 201]).toContain(qRes.status());
      const qBody = (await qRes.json()) as { id: string };
      createdQuestionId = qBody.id;

      // Referenced chapter deletion must be rejected with 409 Conflict
      const deleteReferencedCh = await request.delete(
        `${API_BASE}/api/admin/chapters/${createdPhysicsChapterId}`,
        { headers: { Authorization: `Bearer ${adminAToken}` } },
      );
      expect(deleteReferencedCh.status()).toBe(409);
    } finally {
      if (createdQuestionId) {
        await request
          .delete(`${API_BASE}/api/admin/questions/${createdQuestionId}`, {
            headers: { Authorization: `Bearer ${adminAToken}` },
          })
          .catch(() => undefined);
      }
      if (createdPhysicsChapterId) {
        await request
          .delete(`${API_BASE}/api/admin/chapters/${createdPhysicsChapterId}`, {
            headers: { Authorization: `Bearer ${adminAToken}` },
          })
          .catch(() => undefined);
      }
      for (const chId of [createdChapter1Id, createdChapter2Id]) {
        if (chId) {
          await request
            .delete(`${API_BASE}/api/admin/chapters/${chId}`, {
              headers: { Authorization: `Bearer ${adminAToken}` },
            })
            .catch(() => undefined);
        }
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
