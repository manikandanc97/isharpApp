import { NextResponse, type NextRequest } from 'next/server';

import { enforceDistributedRateLimit } from '@/lib/rate-limit';
import { isTransientSupabaseError } from '@/lib/supabase/proxy';
import { createClient } from '@/lib/supabase/server';
import { isSecureCookieContext } from '@/lib/supabase/session-config';

export async function POST(request: NextRequest) {
  const rateLimited = await enforceDistributedRateLimit(request, 'auth:refresh', 20, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const supabase = await createClient(isSecureCookieContext(request));
    const { data, error } = await supabase.auth.refreshSession();

    if (error) {
      if (isTransientSupabaseError(error)) {
        return NextResponse.json(
          {
            refreshed: false,
            transient: true,
            message: 'Authentication service is temporarily unavailable.',
          },
          { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
        );
      }
      return NextResponse.json(
        { refreshed: false, message: 'Session has expired.' },
        { status: 401, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    if (!data.session) {
      return NextResponse.json(
        { refreshed: false, message: 'Session has expired.' },
        { status: 401, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    return NextResponse.json(
      { refreshed: true },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return NextResponse.json(
      {
        refreshed: false,
        transient: true,
        message: 'Authentication service is temporarily unavailable.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
