import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, test } from './test-fixtures';

const TEST_PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD || '';
const MOCK_OTP = process.env.DEMO_MOCK_OTP || '123456';
const API_DIR = path.resolve(process.cwd(), '../api');
const TSX_CLI = path.join(API_DIR, 'node_modules/tsx/dist/cli.mjs');

function runIsolatedDbScript(scriptBody: string, envVars: Record<string, string> = {}) {
  const fullScript = `
    const { config } = require('dotenv');
    config({ path: '.env.test' });
    config({ path: '.env.test.local', override: true });
    const dbUrl = process.env.DATABASE_URL || '';
    if (!dbUrl.includes('kjnkfxerxkualtkmswei')) {
      throw new Error('Refusing to run test DB helper against non-test database');
    }
    (async () => {
      const { PrismaClient } = await import('./src/generated/prisma/client.js');
      const { PrismaPg } = await import('@prisma/adapter-pg');
      const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
      try {
        ${scriptBody}
      } finally {
        await prisma.$disconnect();
      }
    })().catch((err) => {
      console.error(err);
      process.exit(1);
    });
  `;
  return execFileSync(process.execPath, [TSX_CLI, '-e', fullScript], {
    cwd: API_DIR,
    env: { ...process.env, ...envVars },
    encoding: 'utf-8',
  });
}

function expireDemoAttemptInTestDb(attemptId: string) {
  runIsolatedDbScript(
    `
    await prisma.demoAttempt.update({
      where: { id: process.env.TARGET_ATTEMPT_ID },
      data: { expiresAt: new Date(Date.now() - 10_000) },
    });
    `,
    { TARGET_ATTEMPT_ID: attemptId },
  );
}

function resetDemoOtpRateLimitBucketsInTestDb() {
  runIsolatedDbScript(`
    await prisma.$executeRawUnsafe('DELETE FROM "rate_limit_buckets" WHERE "key" LIKE $1', 'demo:otp%');
  `);
}

function cleanupDemoTestDataInTestDb(phones: string[], attemptIds: string[]) {
  runIsolatedDbScript(
    `
    const phones = JSON.parse(process.env.CLEANUP_PHONES || '[]');
    const attemptIds = JSON.parse(process.env.CLEANUP_ATTEMPT_IDS || '[]');
    const normalizedPhones = phones.map((p) => '+91' + p.replace(/\\D/g, '').slice(-10));

    const leads = normalizedPhones.length
      ? await prisma.demoLead.findMany({ where: { normalizedPhone: { in: normalizedPhones } }, select: { id: true } })
      : [];
    const leadIds = leads.map((l) => l.id);

    const sessions = leadIds.length
      ? await prisma.demoAccessSession.findMany({ where: { leadId: { in: leadIds } }, select: { id: true, visitorId: true } })
      : [];
    const visitorIds = Array.from(new Set(sessions.map((s) => s.visitorId).filter(Boolean)));

    const attempts = await prisma.demoAttempt.findMany({
      where: {
        OR: [
          ...(attemptIds.length ? [{ id: { in: attemptIds } }] : []),
          ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
          ...(visitorIds.length ? [{ visitorId: { in: visitorIds } }] : []),
        ],
      },
      select: { id: true, visitorId: true },
    });
    const allAttemptIds = Array.from(new Set([...attemptIds, ...attempts.map((a) => a.id)]));
    const allVisitorIds = Array.from(new Set([...visitorIds, ...attempts.map((a) => a.visitorId)]));

    if (allAttemptIds.length) {
      await prisma.demoAnalyticsEvent.deleteMany({ where: { attemptId: { in: allAttemptIds } } });
      await prisma.demoAttemptQuestion.deleteMany({ where: { attemptId: { in: allAttemptIds } } });
      await prisma.demoAttempt.deleteMany({ where: { id: { in: allAttemptIds } } });
    }
    if (allVisitorIds.length) {
      await prisma.demoAnalyticsEvent.deleteMany({ where: { visitorId: { in: allVisitorIds } } });
      await prisma.demoVisitorQuestionExposure.deleteMany({ where: { visitorId: { in: allVisitorIds } } });
      await prisma.demoAccessSession.deleteMany({ where: { visitorId: { in: allVisitorIds } } });
    }
    if (normalizedPhones.length) {
      await prisma.demoOtpChallenge.deleteMany({ where: { normalizedPhone: { in: normalizedPhones } } });
    }
    if (leadIds.length) {
      await prisma.demoLead.deleteMany({ where: { id: { in: leadIds } } });
    }
    if (allVisitorIds.length) {
      await prisma.demoVisitor.deleteMany({ where: { id: { in: allVisitorIds } } });
    }
    `,
    {
      CLEANUP_PHONES: JSON.stringify(phones),
      CLEANUP_ATTEMPT_IDS: JSON.stringify(attemptIds),
    },
  );
}

function makeSyntheticPhone(seedOffset: number): string {
  const base = (Date.now() + seedOffset).toString().slice(-8);
  return `98${base}`;
}

async function signInAdmin(page: import('@playwright/test').Page) {
  await page.goto('/administration', { waitUntil: 'domcontentloaded' });
  const res = await page.request.post('/api/auth/admin-login', {
    data: { email: 'admin.primary@example.com', password: TEST_PASSWORD },
  });
  expect(res.status()).toBe(200);
}

async function createDemoPoolQuestion(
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
      language: 'BILINGUAL',
      difficulty: 'MEDIUM',
      textEn: params.textEn,
      textTa: `${params.textEn} தமிழ்`,
      solutionEn: params.solutionEn,
      solutionTa: `${params.solutionEn} தமிழ் தீர்வு`,
      options: [
        { label: '1', textEn: `${params.externalId} Opt 1`, textTa: 'விருப்பம் 1', isCorrect: true },
        { label: '2', textEn: `${params.externalId} Opt 2`, textTa: 'விருப்பம் 2', isCorrect: false },
        { label: '3', textEn: `${params.externalId} Opt 3`, textTa: 'விருப்பம் 3', isCorrect: false },
        { label: '4', textEn: `${params.externalId} Opt 4`, textTa: 'விருப்பம் 4', isCorrect: false },
      ],
    },
  });
  expect([200, 201], await res.text()).toContain(res.status());
  return ((await res.json()) as { id: string }).id;
}

async function authenticateDemoViaApi(
  page: import('@playwright/test').Page,
  phone: string,
) {
  const reqRes = await page.request.post('/api/demo/otp/request', {
    data: { phone, marketingConsent: false },
  });
  expect(reqRes.status(), await reqRes.text()).toBe(201);
  const reqBody = (await reqRes.json()) as {
    challengeId: string;
    isMockMode: boolean;
  };
  expect(reqBody.isMockMode).toBe(true);

  const verifyRes = await page.request.post('/api/demo/otp/verify', {
    data: {
      challengeId: reqBody.challengeId,
      otp: MOCK_OTP,
      marketingConsent: false,
    },
  });
  expect(verifyRes.status(), await verifyRes.text()).toBe(201);
  return (await verifyRes.json()) as {
    verified: boolean;
    sessionToken: string;
    expiresAt: string;
  };
}

test.describe('Phase 9 — Public Demo E2E', () => {
  test.beforeAll(() => {
    resetDemoOtpRateLimitBucketsInTestDb();
  });

  test.afterAll(() => {
    resetDemoOtpRateLimitBucketsInTestDb();
  });

  test('Demo registration, mock OTP, question selection, exam access, resume, submission, results, and solution visibility', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const runTag = `P9DEMO-${Date.now().toString(36).toUpperCase()}`;
    const phoneA = makeSyntheticPhone(11);
    const createdQuestionIds: string[] = [];
    const createdAttemptIds: string[] = [];

    const adminCtx = TEST_PASSWORD ? await browser.newContext() : null;
    const adminPage = adminCtx ? await adminCtx.newPage() : null;
    const visitorCtx = await browser.newContext();
    const page = await visitorCtx.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    try {
      // Seed 6 eligible NEET questions if admin password is available so pool is guaranteed non-empty
      if (adminPage) {
        await signInAdmin(adminPage);
        const subjects: Array<'PHYSICS' | 'CHEMISTRY' | 'BIOLOGY'> = [
          'PHYSICS',
          'CHEMISTRY',
          'BIOLOGY',
          'BIOLOGY',
          'BIOLOGY',
          'BIOLOGY',
        ];
        for (let i = 0; i < subjects.length; i++) {
          createdQuestionIds.push(
            await createDemoPoolQuestion(adminPage, {
              externalId: `${runTag}-Q${i + 1}`,
              subjectCode: subjects[i],
              textEn: `${runTag} Question ${i + 1}`,
              solutionEn: `${runTag} Solution ${i + 1}`,
            }),
          );
        }
      }

      // 1. Unauthenticated access must be rejected
      const unauthActive = await page.request.get('/api/demo/attempts/active');
      expect(unauthActive.status()).toBe(401);
      const unauthStart = await page.request.post('/api/demo/attempts', {
        data: { subject: 'ALL', language: 'en', questionCount: 6 },
      });
      expect(unauthStart.status()).toBe(401);

      // 2. Navigate to /demo-test and verify Mock OTP gate
      await page.goto('/demo-test', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Development Mock OTP Mode Active')).toBeVisible();

      // Request OTP
      await page.locator('#demo-mobile-input').fill(phoneA);
      const otpReqPromise = page.waitForResponse(
        (res) => res.url().includes('/api/demo/otp/request') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /Send OTP/i }).click();
      const otpReqRes = await otpReqPromise;
      expect(otpReqRes.status()).toBe(201);
      const otpReqJson = (await otpReqRes.json()) as { isMockMode: boolean; challengeId: string };
      expect(otpReqJson.isMockMode).toBe(true);

      // Wrong OTP fails
      await page.locator('#demo-otp-input').fill('000000');
      const wrongVerifyPromise = page.waitForResponse(
        (res) => res.url().includes('/api/demo/otp/verify') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /Verify & Start Demo Test/i }).click();
      const wrongVerifyRes = await wrongVerifyPromise;
      expect(wrongVerifyRes.status()).toBe(400);
      await expect(page.getByRole('alert').filter({ hasText: /Incorrect OTP/i })).toBeVisible();

      // Correct mock OTP succeeds and transitions to Lobby
      await page.locator('#demo-otp-input').fill(MOCK_OTP);
      const okVerifyPromise = page.waitForResponse(
        (res) => res.url().includes('/api/demo/otp/verify') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /Verify & Start Demo Test/i }).click();
      const okVerifyRes = await okVerifyPromise;
      expect(okVerifyRes.status()).toBe(201);

      await expect(page.getByRole('button', { name: /Start Free Demo Test/i })).toBeVisible({
        timeout: 15_000,
      });

      // Verify HttpOnly session cookie and zero sensitive browser storage
      const cookies = await visitorCtx.cookies();
      const demoCookie = cookies.find((c) => c.name === 'isharp_demo_session');
      expect(demoCookie).toBeTruthy();
      expect(demoCookie?.httpOnly).toBe(true);
      expect(demoCookie?.sameSite).toBe('Lax');

      const storageDump = await page.evaluate(() => ({
        ls: JSON.stringify(localStorage),
        ss: JSON.stringify(sessionStorage),
      }));
      expect(storageDump.ls).not.toContain('isharp_demo_session');
      expect(storageDump.ss).not.toContain('isharp_demo_session');
      expect(storageDump.ls).not.toContain(MOCK_OTP);

      // 3. Question selection & exam access (Quick Drill = 6 questions, English)
      const quickDrillBtn = page.getByRole('button', { name: /Quick Drill/i });
      if (await quickDrillBtn.isVisible()) {
        await quickDrillBtn.click();
      }
      const englishBtn = page.getByRole('button', { name: /English Only|English \(Only\)/i }).first();
      if (await englishBtn.isVisible()) {
        await englishBtn.click();
      }

      const startAttemptPromise = page.waitForResponse(
        (res) => res.url().endsWith('/api/demo/attempts') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /Start Free Demo Test/i }).click();
      const startAttemptRes = await startAttemptPromise;
      expect(startAttemptRes.status()).toBe(201);

      const startedPkg = (await startAttemptRes.json()) as {
        attemptId: string;
        status: string;
        questions: Array<{
          id: string;
          solutionEn?: unknown;
          solutionTa?: unknown;
          solutionImageUrl?: unknown;
          numericalAnswer?: unknown;
          options: Array<{ id: string; isCorrect?: unknown }>;
        }>;
      };
      createdAttemptIds.push(startedPkg.attemptId);
      expect(startedPkg.status).toBe('IN_PROGRESS');
      expect(startedPkg.questions.length).toBe(6);

      // Pre-submission answer/solution protection check
      for (const q of startedPkg.questions) {
        expect(q.solutionEn).toBeUndefined();
        expect(q.solutionTa).toBeUndefined();
        expect(q.solutionImageUrl).toBeUndefined();
        expect(q.numericalAnswer).toBeUndefined();
        for (const opt of q.options) {
          expect(opt.isCorrect).toBeUndefined();
        }
      }

      // 4. Answer Q1 and verify reload resumes attempt with saved answer
      await expect(page.getByText(/Time Left:/i)).toBeVisible();
      const firstOption = page.locator('label').first();
      const saveAnswerPromise = page.waitForResponse(
        (res) => res.url().includes('/answer') && res.request().method() === 'PATCH',
      );
      await firstOption.click();
      const saveAnswerRes = await saveAnswerPromise;
      expect(saveAnswerRes.status()).toBe(200);

      // Reload /demo-test -> should resume directly into runner
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByText(/Time Left:/i)).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('label').first()).toHaveClass(/border-brand-red/);

      // 5. Submit attempt and verify results + solution visibility
      const submitHeaderBtn = page.getByRole('button', { name: /^Submit Test$/i });
      await submitHeaderBtn.click();
      const submitAttemptPromise = page.waitForResponse(
        (res) => res.url().includes('/submit') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /Yes, Submit Now/i }).click();
      const submitAttemptRes = await submitAttemptPromise;
      expect(submitAttemptRes.status()).toBe(201);

      const finalizedPkg = (await submitAttemptRes.json()) as {
        attemptId: string;
        status: string;
        result?: { totalScore: number; maxMarks: number; accuracy: number };
        questions: Array<{
          id: string;
          solutionEn?: string | null;
          options: Array<{ id: string; isCorrect?: boolean }>;
        }>;
      };
      expect(finalizedPkg.status).toBe('SUBMITTED');
      expect(finalizedPkg.result).toBeTruthy();
      expect(finalizedPkg.questions.some((q) => q.options.some((o) => o.isCorrect === true))).toBe(true);

      // Scorecard UI & solution visibility
      await expect(page.getByText('Comprehensive Bilingual Solution Keys')).toBeVisible({
        timeout: 15_000,
      });

      // Idempotent re-submit
      const resubmitRes = await page.request.post(
        `/api/demo/attempts/${encodeURIComponent(startedPkg.attemptId)}/submit`,
      );
      expect([200, 201]).toContain(resubmitRes.status());
      const resubmitJson = (await resubmitRes.json()) as { attemptId: string; status: string };
      expect(resubmitJson.attemptId).toBe(startedPkg.attemptId);
      expect(resubmitJson.status).toBe('SUBMITTED');

      expect(pageErrors).toEqual([]);
      expect(consoleErrors.filter((e) => !e.includes('status of 400'))).toEqual([]);
    } finally {
      cleanupDemoTestDataInTestDb([phoneA], createdAttemptIds);
      if (adminPage) {
        for (const qId of createdQuestionIds) {
          await adminPage.request.delete(`/api/admin/questions/${qId}`).catch(() => {});
        }
      }
      await adminCtx?.close();
      await visitorCtx.close();
    }
  });

  test('Session isolation, duplicate attempt prevention, attempt expiry, and rate limiting', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const phoneA = makeSyntheticPhone(21);
    const phoneB = makeSyntheticPhone(32);
    const phoneRate = makeSyntheticPhone(43);
    const phoneMaxTry = makeSyntheticPhone(54);
    const createdAttemptIds: string[] = [];

    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();

    try {
      await authenticateDemoViaApi(pageA, phoneA);
      await authenticateDemoViaApi(pageB, phoneB);

      // 1. Duplicate attempt prevention via idempotencyKey
      const idemKey = `p9-idem-${Date.now()}`;
      const start1 = await pageA.request.post('/api/demo/attempts', {
        data: { subject: 'ALL', language: 'en', questionCount: 6, idempotencyKey: idemKey },
      });
      expect(start1.status(), await start1.text()).toBe(201);
      const pkg1 = (await start1.json()) as {
        attemptId: string;
        questions: Array<{ id: string; options: Array<{ id: string }> }>;
      };
      createdAttemptIds.push(pkg1.attemptId);

      const start2 = await pageA.request.post('/api/demo/attempts', {
        data: { subject: 'ALL', language: 'en', questionCount: 6, idempotencyKey: idemKey },
      });
      expect([200, 201]).toContain(start2.status());
      const pkg2 = (await start2.json()) as { attemptId: string };
      expect(pkg2.attemptId).toBe(pkg1.attemptId);

      // 2. Session isolation (Visitor B cannot access Visitor A's attempt)
      const bGet = await pageB.request.get(`/api/demo/attempts/${pkg1.attemptId}`);
      expect(bGet.status()).toBe(403);

      const bPatch = await pageB.request.patch(`/api/demo/attempts/${pkg1.attemptId}/answer`, {
        data: {
          questionId: pkg1.questions[0].id,
          selectedOptionId: pkg1.questions[0].options[0].id,
        },
      });
      expect(bPatch.status()).toBe(403);

      const bSubmit = await pageB.request.post(`/api/demo/attempts/${pkg1.attemptId}/submit`);
      expect(bSubmit.status()).toBe(403);

      const bAbandon = await pageB.request.post(`/api/demo/attempts/${pkg1.attemptId}/abandon`);
      expect(bAbandon.status()).toBe(403);

      // 3. Attempt expiry auto-finalizes and blocks further answers
      expireDemoAttemptInTestDb(pkg1.attemptId);

      const expiredGet = await pageA.request.get(`/api/demo/attempts/${pkg1.attemptId}`);
      expect(expiredGet.status()).toBe(200);
      const expiredJson = (await expiredGet.json()) as { status: string };
      expect(expiredJson.status).toBe('EXPIRED');

      const expiredPatch = await pageA.request.patch(`/api/demo/attempts/${pkg1.attemptId}/answer`, {
        data: {
          questionId: pkg1.questions[0].id,
          selectedOptionId: pkg1.questions[0].options[0].id,
        },
      });
      expect(expiredPatch.status()).toBe(400);

      const activeAfterExpiry = await pageA.request.get('/api/demo/attempts/active');
      expect(activeAfterExpiry.status()).toBe(200);
      expect(await activeAfterExpiry.json()).toEqual({ attempt: null });

      // 4. Rate limiting: OTP request resend cooldown (429)
      const rl1 = await pageA.request.post('/api/demo/otp/request', {
        data: { phone: phoneRate },
      });
      expect(rl1.status()).toBe(201);

      const rl2 = await pageA.request.post('/api/demo/otp/request', {
        data: { phone: phoneRate },
      });
      expect(rl2.status()).toBe(429);

      // 5. Rate limiting: OTP verify maxAttempts lockout
      const maxReq = await pageA.request.post('/api/demo/otp/request', {
        data: { phone: phoneMaxTry },
      });
      expect(maxReq.status()).toBe(201);
      const { challengeId } = (await maxReq.json()) as { challengeId: string };

      for (let i = 0; i < 5; i++) {
        const badRes = await pageA.request.post('/api/demo/otp/verify', {
          data: { challengeId, otp: '000000' },
        });
        expect(badRes.status()).toBe(400);
      }

      // 6th attempt even with valid OTP must be rejected because challenge is locked/exhausted
      const lockedRes = await pageA.request.post('/api/demo/otp/verify', {
        data: { challengeId, otp: MOCK_OTP },
      });
      expect(lockedRes.status()).toBe(400);
    } finally {
      cleanupDemoTestDataInTestDb(
        [phoneA, phoneB, phoneRate, phoneMaxTry],
        createdAttemptIds,
      );
      await ctxA.close();
      await ctxB.close();
    }
  });
});
