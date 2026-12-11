import { NextResponse, type NextRequest } from 'next/server';

import { authProxyErrorResponse } from '@/lib/api-proxy-response';
import { getLoginErrorMessage } from '@/lib/auth-error';
import { resolvePostAuthDestination } from '@/lib/auth-redirect';
import {
  clearAuthRedirectCookies,
  readAuthRedirectCookiesFromRequest,
} from '@/lib/auth-redirect-cookies';
import type { AuthenticatedSession } from '@/lib/auth-session';
import { retryTransientAuth } from '@/lib/auth-verification';
import { getNestApiClient } from '@/lib/nest-api';
import { enforceDistributedRateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';
import { isSecureCookieContext } from '@/lib/supabase/session-config';

type LoginBody = { email: string; password: string };

function isLoginBody(body: unknown): body is LoginBody {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  const input = body as Record<string, unknown>;
  return (
    keys.length === 2 &&
    keys.includes('email') &&
    keys.includes('password') &&
    typeof input.email === 'string' &&
    typeof input.password === 'string' &&
    input.email.length <= 320 &&
    input.password.length >= 6 &&
    input.password.length <= 128
  );
}

export async function POST(request: NextRequest) {
  const rateLimited = await enforceDistributedRateLimit(request, 'auth:login', 10, 60_000);
  if (rateLimited) return rateLimited;

  const body = await request.json().catch(() => null);
  if (!isLoginBody(body)) {
    return NextResponse.json(
      { message: 'A valid email and password are required.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const cleanEmail = body.email.trim().toLowerCase();
  const accountRateLimited = await enforceDistributedRateLimit(
    request,
    'auth:login:account',
    10,
    60_000,
    cleanEmail,
  );
  if (accountRateLimited) return accountRateLimited;

  const secure = isSecureCookieContext(request);

  try {
    const supabase = await createClient(secure);
    let { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: body.password,
    });

    if (error && body.password.trim() !== body.password) {
      const retryResult = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: body.password.trim(),
      });
      if (!retryResult.error && retryResult.data.session) {
        data = retryResult.data;
        error = null;
      }
    }

    if (error || !data.session?.access_token || !data.user) {
      const isRateLimited =
        error?.status === 429 ||
        error?.message?.toLowerCase().includes('rate limit') ||
        error?.message?.toLowerCase().includes('too many requests');

      const isNetworkError =
        error?.message?.toLowerCase().includes('fetch failed') ||
        error?.name === 'AuthRetryableFetchError' ||
        error?.status === 0;

      const isServerError =
        (typeof error?.status === 'number' && error.status >= 500) ||
        error?.message?.toLowerCase().includes('internal server error') ||
        error?.message?.toLowerCase().includes('service unavailable');

      return NextResponse.json(
        { message: getLoginErrorMessage(error) },
        {
          status: isRateLimited ? 429 : isNetworkError || isServerError ? 503 : 401,
          headers: { 'Cache-Control': 'no-store, private' },
        },
      );
    }

    let session: AuthenticatedSession;
    try {
      session = await retryTransientAuth(() =>
        getNestApiClient({ timeoutMs: 20_000 }).request<AuthenticatedSession>(
          '/api/auth/me',
          { accessToken: data.session!.access_token, cache: 'no-store' },
        ),
      );
    } catch (nestErr) {
      await supabase.auth.signOut();
      return authProxyErrorResponse(nestErr, 'Login');
    }

    const { returnUrl } = readAuthRedirectCookiesFromRequest(request);
    const destination = resolvePostAuthDestination(session, returnUrl);

    if (session.roles.includes('ADMIN') || session.roles.includes('SUPERADMIN')) {
      void getNestApiClient({ timeoutMs: 3_000 })
        .request('/api/auth/login-audit', {
          method: 'POST',
          accessToken: data.session.access_token,
          cache: 'no-store',
        })
        .catch(() => undefined);
    }

    const response = NextResponse.json(
      { destination, session },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );

    clearAuthRedirectCookies(response, secure);
    return response;
  } catch {
    return NextResponse.json(
      { message: 'The authentication service is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
