import { expect, test } from '@playwright/test';

test.describe('Checkpoint 2 Browser Storage & Endpoint Security', () => {
  test('demo-test page does not persist ACTIVE_ATTEMPT_KEY or auth tokens in browser storage', async ({
    page,
  }) => {
    await page.goto('/demo-test', { waitUntil: 'domcontentloaded' });

    const storageAudit = await page.evaluate(() => {
      const lsKeys = Object.keys(window.localStorage);
      const ssKeys = Object.keys(window.sessionStorage);
      return { lsKeys, ssKeys };
    });

    expect(storageAudit.ssKeys).not.toContain('isharp_active_demo_attempt_id');
    expect(
      storageAudit.lsKeys.some(
        (k) => k === 'supabase.auth.token' || /^sb-.*-auth-token/.test(k),
      ),
    ).toBe(false);
    expect(
      storageAudit.lsKeys.some(
        (k) =>
          k.startsWith('isharp:dpp:practiced:') ||
          k.startsWith('isharp:dpp:bookmarked:'),
      ),
    ).toBe(false);
  });

  test('protected DPP and Demo Active Attempt BFF routes fail closed with 401 when unauthenticated', async ({
    request,
  }) => {
    const dppGet = await request.get('/api/student/dpp/states');
    expect(dppGet.status()).toBe(401);

    const dppReconcile = await request.post('/api/student/dpp/reconcile', {
      data: { entries: [] },
    });
    expect(dppReconcile.status()).toBe(401);

    const demoActive = await request.get('/api/demo/attempts/active');
    expect(demoActive.status()).toBe(401);
  });
});
