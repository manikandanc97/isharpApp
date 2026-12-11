import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

import { ApiClientError } from '@/lib/api-client';
import { resolvePostAuthDestination } from '@/lib/auth-redirect';
import {
  clearAuthRedirectCookies,
  readAuthRedirectCookiesFromRequest,
  setAuthRedirectCookies,
} from '@/lib/auth-redirect-cookies';
import type { AuthenticatedSession } from '@/lib/auth-session';
import { retryTransientAuth } from '@/lib/auth-verification';
import { getNestApiClient } from '@/lib/nest-api';
import {
  getOAuthCallbackState,
  OAUTH_POPUP_CHANNEL,
  OAUTH_POPUP_COOKIE,
  type OAuthCallbackState,
} from '@/lib/oauth-flow';
import { createClient } from '@/lib/supabase/server';
import { isSecureCookieContext } from '@/lib/supabase/session-config';

function clearPopupCookie(response: NextResponse) {
  response.cookies.delete(OAUTH_POPUP_COOKIE);
  return response;
}

function loginErrorRedirect(request: NextRequest, state: OAuthCallbackState) {
  const url = new URL('/login', request.url);
  const response = NextResponse.redirect(url);
  setAuthRedirectCookies(response, {
    notice: `oauth_${state}`,
    secure: isSecureCookieContext(request),
  });
  return clearPopupCookie(response);
}

function popupResultResponse(
  request: NextRequest,
  result:
    | { type: 'isharp:oauth-complete'; destination: string }
    | { type: 'isharp:oauth-error'; state: string },
) {
  const nonce = randomUUID();
  const serializedResult = JSON.stringify(result).replace(/</g, '\\u003c');
  const serializedOrigin = JSON.stringify(request.nextUrl.origin);
  const serializedChannel = JSON.stringify(OAUTH_POPUP_CHANNEL);
  const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Google sign-in</title></head>
  <body>
    <p id="status">Completing Google sign-in&hellip;</p>
    <script nonce="${nonce}">
      const result = ${serializedResult};
      try {
        const channel = new BroadcastChannel(${serializedChannel});
        channel.postMessage(result);
        channel.close();
      } catch {}
      if (window.opener) window.opener.postMessage(result, ${serializedOrigin});
      window.close();
      setTimeout(() => {
        document.getElementById('status').textContent = 'Sign-in complete. You can close this window.';
      }, 250);
    </script>
  </body>
</html>`;

  const response = new NextResponse(html, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        `default-src 'none'; script-src 'nonce-${nonce}'`,
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
  return clearPopupCookie(response);
}

function errorResponse(
  request: NextRequest,
  isPopup: boolean,
  state: OAuthCallbackState,
) {
  return isPopup
    ? popupResultResponse(request, { type: 'isharp:oauth-error', state })
    : loginErrorRedirect(request, state);
}

export async function GET(request: NextRequest) {
  const isPopup =
    request.nextUrl.searchParams.get('popup') === '1' ||
    request.cookies.get(OAUTH_POPUP_COOKIE)?.value === '1';

  const state = getOAuthCallbackState(request.nextUrl.searchParams);
  if (state) {
    return errorResponse(request, isPopup, state);
  }

  try {
    const secure = isSecureCookieContext(request);
    const supabase = await createClient(secure);
    const { data, error } = await supabase.auth.exchangeCodeForSession(
      request.nextUrl.searchParams.get('code')!,
    );
    if (error || !data.session?.access_token) {
      return errorResponse(request, isPopup, 'exchange_failed');
    }

    const session = await retryTransientAuth(() =>
      getNestApiClient({ timeoutMs: 20_000 }).request<AuthenticatedSession>(
        '/api/auth/me',
        { accessToken: data.session.access_token, cache: 'no-store' },
      ),
    );

    const { returnUrl } = readAuthRedirectCookiesFromRequest(request);
    const destination = resolvePostAuthDestination(session, returnUrl);

    const response = isPopup
      ? popupResultResponse(request, {
          type: 'isharp:oauth-complete',
          destination,
        })
      : clearPopupCookie(NextResponse.redirect(new URL(destination, request.url)));

    clearAuthRedirectCookies(response, secure);
    return response;
  } catch (error) {
    console.error(
      '[AuthCallback] Failed to complete Google sign-in:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    if (error instanceof ApiClientError) {
      if (error.status === 403) {
        return errorResponse(request, isPopup, 'account_inactive');
      }
      if (error.status === 409) {
        return errorResponse(request, isPopup, 'account_conflict');
      }
    }
    return errorResponse(request, isPopup, 'exchange_failed');
  }
}
