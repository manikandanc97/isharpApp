import { NextResponse, type NextRequest } from 'next/server';

import { authProxyErrorResponse } from '@/lib/api-proxy-response';
import { getSignupErrorMessage } from '@/lib/auth-error';
import type { AuthenticatedSession } from '@/lib/auth-session';
import { retryTransientAuth } from '@/lib/auth-verification';
import { getNestApiClient } from '@/lib/nest-api';
import { enforceDistributedRateLimit } from '@/lib/rate-limit';
import {
  buildOAuthCallbackUrl,
  getPostAuthDestination,
} from '@/lib/oauth-flow';
import { createClient } from '@/lib/supabase/server';
import { isSecureCookieContext } from '@/lib/supabase/session-config';
import { validateRegistration } from '@/lib/validation';

type RegisterBody = {
  email: string;
  password: string;
  confirmPassword: string;
};

function isRegisterBody(body: unknown): body is RegisterBody {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  const input = body as Record<string, unknown>;
  return (
    keys.length === 3 &&
    keys.includes('email') &&
    keys.includes('password') &&
    keys.includes('confirmPassword') &&
    typeof input.email === 'string' &&
    typeof input.password === 'string' &&
    typeof input.confirmPassword === 'string' &&
    input.email.length <= 320 &&
    input.password.length <= 128 &&
    input.confirmPassword.length <= 128
  );
}

export async function POST(request: NextRequest) {
  const rateLimited = await enforceDistributedRateLimit(request, 'auth:register', 5, 60_000);
  if (rateLimited) return rateLimited;

  const body = await request.json().catch(() => null);
  if (!isRegisterBody(body)) {
    return NextResponse.json(
      { message: 'Valid registration details are required.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const fieldErrors = validateRegistration(body);
  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { message: 'Please correct the highlighted fields.', errors: fieldErrors },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const normalizedEmail = body.email.trim().toLowerCase();
  const accountRateLimited = await enforceDistributedRateLimit(
    request,
    'auth:register:account',
    5,
    60_000,
    normalizedEmail,
  );
  if (accountRateLimited) return accountRateLimited;
  const secure = isSecureCookieContext(request);

  try {
    const supabase = await createClient(secure);
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: body.password,
      options: {
        emailRedirectTo: buildOAuthCallbackUrl(request.nextUrl.origin),
      },
    });

    if (error) {
      return NextResponse.json(
        { message: getSignupErrorMessage(error) },
        {
          status: error.status === 429 ? 429 : 400,
          headers: { 'Cache-Control': 'no-store, private' },
        },
      );
    }

    if (
      Array.isArray(data.user?.identities) &&
      data.user.identities.length === 0
    ) {
      return NextResponse.json(
        { code: 'existing-account', message: 'An account with this email already exists.' },
        { status: 409, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    if (data.session?.access_token) {
      try {
        const session = await retryTransientAuth(() =>
          getNestApiClient({ timeoutMs: 20_000 }).request<AuthenticatedSession>(
            '/api/auth/me',
            { accessToken: data.session!.access_token, cache: 'no-store' },
          ),
        );
        return NextResponse.json(
          {
            confirmed: true,
            destination: getPostAuthDestination(session),
          },
          { headers: { 'Cache-Control': 'no-store, private' } },
        );
      } catch (nestErr) {
        await supabase.auth.signOut();
        return authProxyErrorResponse(nestErr, 'Register');
      }
    }

    return NextResponse.json(
      {
        confirmed: false,
        email: normalizedEmail,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return NextResponse.json(
      { message: 'Registration failed. Please check your network connection.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
