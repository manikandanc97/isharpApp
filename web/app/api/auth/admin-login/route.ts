import { authProxyErrorResponse } from '@/lib/api-proxy-response';
import { getLoginErrorMessage } from '@/lib/auth-error';
import type { AuthenticatedSession } from '@/lib/auth-session';
import { retryTransientAuth } from '@/lib/auth-verification';
import { getNestApiClient } from '@/lib/nest-api';
import { createClient } from '@/lib/supabase/server';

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

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isLoginBody(body)) {
    return Response.json(
      { message: 'A valid email and password are required.' },
      { status: 400 },
    );
  }

  try {
    const supabase = await createClient();
    const cleanEmail = body.email.trim().toLowerCase();
    let { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: body.password,
    });

    // Fallback: If failed and password had accidental whitespace (e.g., from copy-paste or autocorrect)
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
      console.warn(`[AdminLogin] Auth failed for ${cleanEmail}:`, error?.message, error?.status);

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

      const message = getLoginErrorMessage(error);

      if (!isNetworkError && !isServerError) {
        void getNestApiClient({ timeoutMs: 3_000 })
          .request('/api/auth/login-failed', {
            method: 'POST',
            body: { email: cleanEmail, reason: error?.message || 'Invalid credentials' },
            cache: 'no-store',
          })
          .catch(() => undefined);
      }

      return Response.json(
        { message },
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
      return authProxyErrorResponse(nestErr, 'AdminLogin');
    }

    const isSuperadmin = session.roles.includes('SUPERADMIN');
    const isAdmin = session.roles.includes('ADMIN');
    if (!isAdmin && !isSuperadmin) {
      void getNestApiClient({ timeoutMs: 3_000 })
        .request('/api/auth/login-failed', {
          method: 'POST',
          body: { email: cleanEmail, reason: 'Non-administrator account' },
          cache: 'no-store',
        })
        .catch(() => undefined);
      await supabase.auth.signOut();
      return Response.json(
        { message: 'This account does not have administrator access.' },
        { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    void getNestApiClient({ timeoutMs: 3_000 })
      .request('/api/auth/login-audit', {
        method: 'POST',
        accessToken: data.session.access_token,
        cache: 'no-store',
      })
      .catch(() => undefined);

    return Response.json(
      {
        destination: '/admin',
        role: 'Administrator',
        displayName: data.user.user_metadata?.display_name ?? 'Administrator',
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return Response.json(
      { message: 'The authentication service is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
