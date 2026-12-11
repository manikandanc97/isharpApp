import type { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

const getUserMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: getUserMock,
      getSession: getSessionMock,
    },
  }),
}));

vi.mock('./config', () => ({
  isSupabaseConfigured: () => true,
}));

vi.mock('../auth-redirect-cookies', () => ({
  setAuthRedirectCookies: vi.fn(),
}));

vi.mock('./session-config', () => ({
  authCookieOptions: {
    httpOnly: true,
    maxAge: 86400,
    sameSite: 'lax',
    secure: false,
    path: '/',
  },
  isSecureCookieContext: () => false,
}));

import {
  getAuthTokenCookies,
  isTransientSupabaseError,
  shouldRefreshSession,
  updateSupabaseSession,
} from './proxy';

function makeRequest(cookies: Array<{ name: string; value: string }>) {
  return {
    cookies: {
      getAll: () => cookies,
    },
  } as unknown as NextRequest;
}

describe('supabase proxy helpers', () => {
  it('excludes code-verifier cookies and sorts chunked auth tokens numerically', () => {
    const cookies = [
      { name: 'sb-proj-auth-token.10', value: 'ten' },
      { name: 'sb-proj-auth-token-code-verifier', value: 'verifier' },
      { name: 'sb-proj-auth-token.2', value: 'two' },
      { name: 'sb-proj-auth-token.0', value: 'zero' },
      { name: 'other-cookie', value: 'x' },
    ];

    const result = getAuthTokenCookies(cookies);
    expect(result.map((c) => c.name)).toEqual([
      'sb-proj-auth-token.0',
      'sb-proj-auth-token.2',
      'sb-proj-auth-token.10',
    ]);
  });

  it('does not force refresh when a fresh session cookie coexists with code-verifier', () => {
    const freshExpiresAt = Math.floor(Date.now() / 1000) + 3600;
    const payload = `base64-${Buffer.from(
      JSON.stringify({ access_token: 'abc', expires_at: freshExpiresAt }),
    ).toString('base64')}`;

    const request = makeRequest([
      { name: 'sb-proj-auth-token.0', value: payload.slice(0, 20) },
      { name: 'sb-proj-auth-token.1', value: payload.slice(20) },
      { name: 'sb-proj-auth-token-code-verifier', value: 'pkce-verifier' },
    ]);

    expect(shouldRefreshSession(request)).toBe(false);
  });

  it('requests refresh when session expires within 2 minutes', () => {
    const expiringSoon = Math.floor(Date.now() / 1000) + 60;
    const payload = JSON.stringify({
      access_token: 'abc',
      expires_at: expiringSoon,
    });

    const request = makeRequest([
      { name: 'sb-proj-auth-token', value: payload },
    ]);

    expect(shouldRefreshSession(request)).toBe(true);
  });

  it('classifies transient Supabase errors without treating 401/403 as transient', () => {
    expect(
      isTransientSupabaseError({ name: 'AuthRetryableFetchError', status: 0 }),
    ).toBe(true);
    expect(isTransientSupabaseError({ status: 429 })).toBe(true);
    expect(isTransientSupabaseError({ status: 503 })).toBe(true);
    expect(isTransientSupabaseError({ message: 'fetch failed' })).toBe(true);

    expect(isTransientSupabaseError({ status: 401, message: 'invalid JWT' })).toBe(
      false,
    );
    expect(isTransientSupabaseError({ status: 403, message: 'forbidden' })).toBe(
      false,
    );
    expect(isTransientSupabaseError(null)).toBe(false);
  });

  it('never trusts unverified cookie expires_at on protected routes and rejects forged cookies', async () => {
    const farFutureExpiresAt = Math.floor(Date.now() / 1000) + 999999;
    const forgedPayload = JSON.stringify({
      access_token: 'forged.jwt.token',
      expires_at: farFutureExpiresAt,
    });

    getUserMock.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 401, message: 'invalid JWT' },
    });

    const request = {
      nextUrl: {
        pathname: '/admin/courses',
        search: '',
        clone() {
          return new URL('http://localhost:3000/admin/courses');
        },
      },
      cookies: {
        getAll: () => [{ name: 'sb-proj-auth-token', value: forgedPayload }],
        set: vi.fn(),
      },
    } as unknown as NextRequest;

    const response = await updateSupabaseSession(request);
    expect(getUserMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/administration');
  });
});
