import { describe, expect, it } from 'vitest';
import { validateSameOriginRequest } from './csrf';

function makeReq(method: string, headers: Record<string, string> = {}) {
  return new Request('https://app.isharp.in/api/auth/login', {
    method,
    headers,
  });
}

describe('validateSameOriginRequest (CSRF protection)', () => {
  it('allows safe methods without origin checks', () => {
    expect(validateSameOriginRequest(makeReq('GET'))).toBeNull();
    expect(validateSameOriginRequest(makeReq('HEAD'))).toBeNull();
    expect(validateSameOriginRequest(makeReq('OPTIONS'))).toBeNull();
  });

  it('rejects Sec-Fetch-Site: cross-site on state-changing requests', async () => {
    const res = validateSameOriginRequest(
      makeReq('POST', {
        'sec-fetch-site': 'cross-site',
        origin: 'https://app.isharp.in',
      }),
    );
    expect(res).not.toBeNull();
    expect(res?.status).toBe(403);
  });

  it('rejects mismatched Origin header on POST/PATCH/DELETE', async () => {
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      const res = validateSameOriginRequest(
        makeReq(method, { origin: 'https://evil.example' }),
      );
      expect(res?.status).toBe(403);
    }
  });

  it('rejects mismatched Referer header when Origin is absent', async () => {
    const res = validateSameOriginRequest(
      makeReq('POST', { referer: 'https://evil.example/attack.html' }),
    );
    expect(res?.status).toBe(403);
  });

  it('allows same-origin POST requests', () => {
    const res = validateSameOriginRequest(
      makeReq('POST', {
        origin: 'https://app.isharp.in',
        'sec-fetch-site': 'same-origin',
      }),
    );
    expect(res).toBeNull();
  });

  it('allows same-origin via x-forwarded-host and x-forwarded-proto', () => {
    const res = validateSameOriginRequest(
      new Request('http://internal:3000/api/admin/courses', {
        method: 'POST',
        headers: {
          'x-forwarded-host': 'isharpacademy.in',
          'x-forwarded-proto': 'https',
          origin: 'https://isharpacademy.in',
        },
      }),
    );
    expect(res).toBeNull();
  });
});
