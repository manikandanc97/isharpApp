import { expect, test as base } from '@playwright/test';

const APPROVED_SUPABASE_HOST = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return 'kjnkfxerxkualtkmswei.supabase.co';
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return 'kjnkfxerxkualtkmswei.supabase.co';
  }
})();

function isBlockedProductionUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'onrender.com' || host.endsWith('.onrender.com')) {
    return true;
  }
  if (host.endsWith('.supabase.co') && host !== APPROVED_SUPABASE_HOST) {
    return true;
  }
  return false;
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const blockedRequests: string[] = [];

    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (isBlockedProductionUrl(url)) {
        blockedRequests.push(url);
        await route.abort('blockedbyclient');
        return;
      }
      await route.continue();
    });

    // eslint-disable-next-line react-hooks/rules-of-hooks
    await use(page);

    expect(
      blockedRequests,
      `Blocked production network requests detected: ${blockedRequests.join(', ')}`,
    ).toEqual([]);
  },
});

export { expect };
