import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const signInWithPasswordMock = vi.fn();
const signUpMock = vi.fn();
const resetPasswordForEmailMock = vi.fn();
const refreshSessionMock = vi.fn();
const signInWithOAuthMock = vi.fn();
const signOutMock = vi.fn();
const nestRequestMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: signInWithPasswordMock,
      signUp: signUpMock,
      resetPasswordForEmail: resetPasswordForEmailMock,
      refreshSession: refreshSessionMock,
      signInWithOAuth: signInWithOAuthMock,
      signOut: signOutMock,
    },
  }),
}));

vi.mock('@/lib/nest-api', () => ({
  getNestApiClient: () => ({
    request: nestRequestMock,
  }),
}));

vi.mock('@/lib/rate-limit', () => ({
  enforceRateLimit: () => null,
  enforceDistributedRateLimit: async () => null,
  resolveTrustedClientIp: () => '127.0.0.1',
}));

describe('Server-managed Auth BFF routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('POST /api/auth/login never leaks access_token or refresh_token in response JSON', async () => {
    signInWithPasswordMock.mockResolvedValueOnce({
      data: {
        user: { id: 'u1' },
        session: {
          access_token: 'secret-access-jwt',
          refresh_token: 'secret-refresh-token',
        },
      },
      error: null,
    });
    nestRequestMock.mockResolvedValueOnce({
      authUserId: 'u1',
      profileId: 'p1',
      roles: ['STUDENT'],
      studentAccess: { category: 'INTERNAL', paymentStatus: 'NOT_REQUIRED', paidAccessUntil: null, hasLearningAccess: true },
    });

    const { POST } = await import('../app/api/auth/login/route');
    const req = new NextRequest('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'student@isharp.in', password: 'Password123!' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const text = await res.text();
    expect(text).not.toContain('secret-access-jwt');
    expect(text).not.toContain('secret-refresh-token');
    expect(text).not.toContain('access_token');
    expect(text).not.toContain('refresh_token');
  });

  it('POST /api/auth/forgot-password returns generic message (enumeration protection)', async () => {
    resetPasswordForEmailMock.mockResolvedValueOnce({ error: { message: 'User not found' } });

    const { POST } = await import('../app/api/auth/forgot-password/route');
    const req = new NextRequest('http://localhost:3000/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'nonexistent@example.com' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.message).toBe('Check your email for password reset link.');
  });

  it('POST /api/auth/refresh returns 401 when refresh fails and never leaks tokens on success', async () => {
    refreshSessionMock.mockResolvedValueOnce({
      data: { session: null },
      error: { status: 401, message: 'Invalid Refresh Token' },
    });

    const { POST } = await import('../app/api/auth/refresh/route');
    const req1 = new NextRequest('http://localhost:3000/api/auth/refresh', { method: 'POST' });
    const res1 = await POST(req1);
    expect(res1.status).toBe(401);

    refreshSessionMock.mockResolvedValueOnce({
      data: { session: { access_token: 'new-jwt', refresh_token: 'new-rt' } },
      error: null,
    });
    const req2 = new NextRequest('http://localhost:3000/api/auth/refresh', { method: 'POST' });
    const res2 = await POST(req2);
    expect(res2.status).toBe(200);
    const text2 = await res2.text();
    expect(text2).toBe(JSON.stringify({ refreshed: true }));
    expect(text2).not.toContain('new-jwt');
    expect(text2).not.toContain('new-rt');
  });

  it('POST /api/auth/oauth/google initiates PKCE on the server and returns authorize URL', async () => {
    signInWithOAuthMock.mockResolvedValueOnce({
      data: { url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test' },
      error: null,
    });

    const { POST } = await import('../app/api/auth/oauth/google/route');
    const req = new NextRequest('http://localhost:3000/api/auth/oauth/google', { method: 'POST' });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.url).toContain('https://accounts.google.com/');
  });
});
