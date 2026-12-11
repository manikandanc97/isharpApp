import { NextResponse, type NextRequest } from 'next/server';

import { buildOAuthCallbackUrl } from '@/lib/oauth-flow';
import { enforceDistributedRateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';
import { isSecureCookieContext } from '@/lib/supabase/session-config';

export async function POST(request: NextRequest) {
  const rateLimited = await enforceDistributedRateLimit(request, 'auth:oauth-google', 15, 60_000);
  if (rateLimited) return rateLimited;
  try {
    const supabase = await createClient(isSecureCookieContext(request));
    const redirectTo = buildOAuthCallbackUrl(request.nextUrl.origin);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error || !data.url) {
      return NextResponse.json(
        { message: 'Google sign-in URL could not be generated.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    return NextResponse.json(
      { url: data.url },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return NextResponse.json(
      { message: 'Google sign-in is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
