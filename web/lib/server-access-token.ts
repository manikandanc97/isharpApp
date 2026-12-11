import 'server-only';

import type { NextRequest } from 'next/server';

import { selectAccessToken } from '@/lib/auth-token';
import { getNestApiBaseUrl } from '@/lib/nest-api';
import { createClient } from '@/lib/supabase/server';

export async function getRequestAccessToken(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  const directToken = selectAccessToken({ authorization });
  if (directToken) return directToken;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) return null;

    const expiresAt = data.session.expires_at;
    const now = Math.floor(Date.now() / 1000);
    if (typeof expiresAt === 'number' && expiresAt <= now) {
      const { data: refreshed, error: refreshError } =
        await supabase.auth.refreshSession();
      if (refreshError || !refreshed.session?.access_token) return null;
      return selectAccessToken({
        supabaseToken: refreshed.session.access_token,
      });
    }

    return selectAccessToken({ supabaseToken: data.session.access_token });
  } catch {
    return null;
  }
}

export async function requireQuestionBankAdminToken(
  request: NextRequest,
): Promise<
  { ok: true; token: string } | { ok: false; response: Response }
> {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return {
      ok: false,
      response: Response.json(
        { message: 'Authentication is required' },
        { status: 401, headers: { 'Cache-Control': 'no-store, private' } },
      ),
    };
  }

  try {
    const res = await fetch(`${getNestApiBaseUrl()}/api/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) {
      return {
        ok: false,
        response: Response.json(
          { message: res.status === 401 ? 'Authentication is required' : 'Forbidden' },
          {
            status: res.status === 401 ? 401 : 403,
            headers: { 'Cache-Control': 'no-store, private' },
          },
        ),
      };
    }
    const profile = (await res.json().catch(() => null)) as {
      roles?: unknown;
    } | null;
    const roles = Array.isArray(profile?.roles) ? profile.roles : [];
    const allowed = roles.some(
      (r) =>
        r === 'ADMIN' || r === 'SUPERADMIN' || r === 'QUESTION_MANAGER',
    );
    if (!allowed) {
      return {
        ok: false,
        response: Response.json(
          { message: 'Forbidden' },
          { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
        ),
      };
    }
    return { ok: true, token };
  } catch {
    return {
      ok: false,
      response: Response.json(
        { message: 'Authorization service is temporarily unavailable.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
      ),
    };
  }
}
