'use client';

import { useEffect } from 'react';
import { isProtectedRoute } from '@/lib/auth-redirect';
import {
  clearLegacySensitiveStorage,
  handleSessionExpired,
  listenCrossTabSession,
  type SessionExpiredOptions,
} from '@/lib/session-manager';

export function SessionExpiryProvider() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Safely remove any obsolete sensitive auth storage keys from pre-BFF sessions
    clearLegacySensitiveStorage();

    // 1. Cross-tab session sync: when another tab logs out or expires
    const unsubscribeCrossTab = listenCrossTabSession(() => {
      if (isProtectedRoute(window.location.pathname)) {
        handleSessionExpired();
      }
    });

    // 2. Tab visibility / Idle wake-up check via server-managed session
    let sessionVerificationPromise: Promise<boolean> | null = null;

    const verifyOrRefreshSession = async (): Promise<boolean> => {
      if (sessionVerificationPromise) return sessionVerificationPromise;
      sessionVerificationPromise = (async () => {
        try {
          const sessionRes = await fetch('/api/session', { cache: 'no-store' });
          if (sessionRes.ok) return true;
          if (sessionRes.status === 503) return true;

          const refreshRes = await fetch('/api/auth/refresh', {
            method: 'POST',
            cache: 'no-store',
          });
          if (refreshRes.ok || refreshRes.status === 503) {
            return true;
          }
          return false;
        } catch {
          return true;
        } finally {
          sessionVerificationPromise = null;
        }
      })();
      return sessionVerificationPromise;
    };

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible' && isProtectedRoute(window.location.pathname)) {
        const valid = await verifyOrRefreshSession();
        if (!valid) {
          handleSessionExpired();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Prevent bfcache back-navigation from showing stale protected pages after logout
    const handlePageShow = async (event: PageTransitionEvent) => {
      if (event.persisted && isProtectedRoute(window.location.pathname)) {
        const valid = await verifyOrRefreshSession();
        if (!valid) {
          handleSessionExpired();
        }
      }
    };
    window.addEventListener('pageshow', handlePageShow);

    // 4. Custom event trigger
    const handleCustomEvent = (event: Event) => {
      const customEvent = event as CustomEvent<SessionExpiredOptions>;
      handleSessionExpired(customEvent.detail);
    };
    window.addEventListener('isharp:session-expired', handleCustomEvent);

    // 5. Global fetch interceptor for 401 responses on internal APIs
    const originalFetch = window.fetch;
    window.fetch = async function (...args) {
      const response = await originalFetch.apply(this, args);
      if (response.status === 401) {
        const input = args[0];
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
            ? input.toString()
            : input instanceof Request
            ? input.url
            : '';

        // Exclude authentication credentials submission & logout endpoints
        const isAuthSubmit =
          url.includes('/api/auth/login') ||
          url.includes('/api/auth/admin-login') ||
          url.includes('/api/auth/register') ||
          url.includes('/api/auth/forgot-password') ||
          url.includes('/api/auth/refresh') ||
          url.includes('/api/auth/logout') ||
          url.includes('/api/auth/callback');

        if (!isAuthSubmit && url.includes('/api/') && isProtectedRoute(window.location.pathname)) {
          if (url.includes('/api/session')) {
            handleSessionExpired();
          } else {
            const valid = await verifyOrRefreshSession();
            if (!valid) {
              handleSessionExpired();
            }
          }
        }
      }
      return response;
    };

    return () => {
      unsubscribeCrossTab();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('isharp:session-expired', handleCustomEvent);
      window.fetch = originalFetch;
    };
  }, []);

  return null;
}
