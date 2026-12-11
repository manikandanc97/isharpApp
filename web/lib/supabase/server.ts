import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { getSupabaseConfig } from '@/lib/supabase/config';
import { getAuthCookieOptions } from '@/lib/supabase/session-config';

export async function createClient(secure = process.env.NODE_ENV === 'production') {
  const cookieStore = await cookies();
  const { url, key } = getSupabaseConfig();
  const cookieOptions = getAuthCookieOptions(secure);

  return createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: 'lax',
              secure: cookieOptions.secure,
              path: '/',
            }),
          );
        } catch {
          // Server Components cannot write cookies. The root proxy refreshes them.
        }
      },
    },
  });
}
