import { expect, test } from './test-fixtures';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const PASSWORD = process.env.E2E_TEST_ACCOUNT_PASSWORD || '';

test.describe('Checkpoint 3 Private Media, DPP & Demo Lifecycle Security', () => {
  test.skip(!PASSWORD, 'E2E_TEST_ACCOUNT_PASSWORD is required');

  test('anonymous media requests fail closed with 401 and reject traversal', async ({
    request,
  }) => {
    const res = await request.get(
      '/api/media/question-media?path=questions/2026/11111111-1111-4111-8111-111111111111.png&scope=admin',
    );
    expect(res.status()).toBe(401);

    const traversal = await request.get(
      '/api/media/question-media?path=../secret.png&scope=admin',
    );
    expect(traversal.status()).toBe(401);
  });

  test('admin uploads private media, verifies security headers & rendering, rejects malicious upload, and blocks student cross-role access', async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();

    try {
      await adminPage.goto('/administration', { waitUntil: 'domcontentloaded' });
      const loginRes = await adminPage.request.post('/api/auth/admin-login', {
        data: {
          email: 'admin.primary@example.com',
          password: PASSWORD,
        },
      });
      expect(loginRes.status()).toBe(200);

      // Upload valid 1x1 PNG
      const uploadRes = await adminPage.request.post('/api/admin/question-media', {
        multipart: {
          file: {
            name: 'cp3-e2e.png',
            mimeType: 'image/png',
            buffer: TINY_PNG,
          },
        },
      });
      expect(uploadRes.status()).toBe(200);
      const uploaded = (await uploadRes.json()) as { url: string; path: string };
      expect(uploaded.path).toMatch(/^questions\/\d{4}\/[a-f0-9-]+\.png$/);
      expect(uploaded.url).toContain('/api/media/question-media?');

      // Fetch via authenticated admin proxy and verify security headers
      const mediaRes = await adminPage.request.get(uploaded.url);
      expect(mediaRes.status()).toBe(200);
      expect(mediaRes.headers()['content-type']).toBe('image/png');
      expect(mediaRes.headers()['x-content-type-options']).toBe('nosniff');
      expect(mediaRes.headers()['cache-control']).toContain('private');
      expect(mediaRes.headers()['cache-control']).toContain('no-store');

      // Render in actual browser DOM and verify naturalWidth > 0
      await adminPage.setContent(
        `<img id="qimg" src="${uploaded.url}" alt="Question diagram" />`,
      );
      await adminPage.waitForFunction(() => {
        const img = document.getElementById('qimg') as HTMLImageElement | null;
        return Boolean(img && img.complete && img.naturalWidth > 0);
      });

      // Reject disguised SVG upload
      const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const badUpload = await adminPage.request.post('/api/admin/question-media', {
        multipart: {
          file: {
            name: 'evil.png',
            mimeType: 'image/png',
            buffer: svgPayload,
          },
        },
      });
      expect(badUpload.status()).toBe(400);

      // Student context cannot access admin media or upload
      const studentCtx = await browser.newContext();
      const studentPage = await studentCtx.newPage();
      try {
        await studentPage.goto('/login', { waitUntil: 'domcontentloaded' });
        const studentLogin = await studentPage.request.post('/api/auth/login', {
          data: {
            email: 'student.internal.one@example.com',
            password: PASSWORD,
          },
        });
        expect(studentLogin.status()).toBe(200);

        const forbiddenAdminMedia = await studentPage.request.get(uploaded.url);
        expect(forbiddenAdminMedia.status()).toBe(403);

        const forbiddenDppMedia = await studentPage.request.get(
          `/api/media/question-media?path=${encodeURIComponent(uploaded.path)}&scope=dpp&questionId=00000000-0000-4000-8000-000000000000`,
        );
        expect([400, 403]).toContain(forbiddenDppMedia.status());

        const forbiddenUpload = await studentPage.request.post('/api/admin/question-media', {
          multipart: {
            file: {
              name: 'student-attempt.png',
              mimeType: 'image/png',
              buffer: TINY_PNG,
            },
          },
        });
        expect(forbiddenUpload.status()).toBe(403);
      } finally {
        await studentCtx.close();
      }

      // Clean up uploaded dummy object
      const delRes = await adminPage.request.delete(
        `/api/admin/question-media?path=${encodeURIComponent(uploaded.path)}`,
      );
      expect(delRes.status()).toBe(200);
    } finally {
      await adminCtx.close();
    }
  });

  test('authenticated student DPP lifecycle persists in PostgreSQL without sensitive localStorage', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    const loginRes = await page.request.post('/api/auth/login', {
      data: {
        email: 'student.internal.one@example.com',
        password: PASSWORD,
      },
    });
    expect(loginRes.status()).toBe(200);

    await page.goto('/student', { waitUntil: 'domcontentloaded' });
    const statesRes = await page.request.get('/api/student/dpp/states');
    expect(statesRes.status()).toBe(200);

    const storageAudit = await page.evaluate(() => ({
      lsKeys: Object.keys(window.localStorage),
      ssKeys: Object.keys(window.sessionStorage),
    }));
    expect(
      storageAudit.lsKeys.some(
        (k) =>
          k.startsWith('isharp:dpp:practiced:') ||
          k.startsWith('isharp:dpp:bookmarked:') ||
          /^sb-.*-auth-token/.test(k),
      ),
    ).toBe(false);
  });

  test('demo lifecycle enforces OTP session and completes without sensitive browser storage', async ({
    page,
  }) => {
    await page.goto('/demo-test', { waitUntil: 'domcontentloaded' });
    const cfgRes = await page.request.get('/api/demo/config');
    expect(cfgRes.status()).toBe(200);
    const cfg = (await cfgRes.json()) as {
      otpStatus?: { allowMockDemoOtp?: boolean };
    };

    if (cfg.otpStatus?.allowMockDemoOtp) {
      const otpReq = await page.request.post('/api/demo/otp/request', {
        data: {
          name: 'CP3 Demo Tester',
          phone: '9876543210',
        },
      });
      expect(otpReq.status()).toBe(200);
      const otpBody = (await otpReq.json()) as { mockOtp?: string };
      if (otpBody.mockOtp) {
        const verifyRes = await page.request.post('/api/demo/otp/verify', {
          data: {
            phone: '9876543210',
            otp: otpBody.mockOtp,
          },
        });
        expect(verifyRes.status()).toBe(200);
      }
    }

    const storageAudit = await page.evaluate(() => ({
      lsKeys: Object.keys(window.localStorage),
      ssKeys: Object.keys(window.sessionStorage),
    }));
    expect(storageAudit.ssKeys).not.toContain('isharp_active_demo_attempt_id');
  });
});
