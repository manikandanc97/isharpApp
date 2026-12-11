import { NextResponse, type NextRequest } from 'next/server';

import { enforceDistributedRateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';
import { isSecureCookieContext } from '@/lib/supabase/session-config';
import { isValidEmail } from '@/lib/validation';

export async function POST(request: NextRequest) {
  const rateLimited = await enforceDistributedRateLimit(request, 'auth:forgot-password', 5, 60_000);
  if (rateLimited) return rateLimited;

  const body = await request.json().catch(() => null);
  const email =
    body &&
    typeof body === 'object' &&
    !Array.isArray(body) &&
    typeof (body as Record<string, unknown>).email === 'string'
      ? (body as { email: string }).email.trim().toLowerCase()
      : '';

  if (!email || email.length > 320 || !isValidEmail(email)) {
    return NextResponse.json(
      { message: 'Enter a valid email address to reset your password.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const accountRateLimited = await enforceDistributedRateLimit(
    request,
    'auth:forgot-password:account',
    5,
    60_000,
    email,
  );
  if (accountRateLimited) return accountRateLimited;

  try {
    const supabase = await createClient(isSecureCookieContext(request));
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${request.nextUrl.origin}/auth/callback`,
    });

    if (error?.status === 429) {
      return NextResponse.json(
        { message: 'Too many reset requests. Please try again later.' },
        { status: 429, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    // Account enumeration protection: always return a generic success message
    return NextResponse.json(
      {
        message: 'Check your email for password reset link.',
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return NextResponse.json(
      { message: 'The reset link could not be sent. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
