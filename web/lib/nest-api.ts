import 'server-only';

import { createApiClient } from '@/lib/api-client';

function isLocalhost(urlStr: string): boolean {
  try {
    const url = new URL(urlStr);
    return (
      url.hostname === 'localhost' ||
      url.hostname === '127.0.0.1' ||
      url.hostname === '0.0.0.0' ||
      url.hostname === '::1'
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the server-side NestJS API base URL.
 *
 * Rules:
 * - In production: strictly disallows localhost. Prioritizes NEXT_PUBLIC_API_URL or API_BASE_URL
 *   if it points to the remote production backend.
 * - In development: preserves localhost backend support while allowing override with API_BASE_URL
 *   or NEXT_PUBLIC_API_URL.
 */
export function getNestApiBaseUrl(): string {
  const isProduction = process.env.NODE_ENV === 'production';
  const apiBaseUrl = process.env.API_BASE_URL?.trim();
  const publicApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (isProduction) {
    // Prefer server-only API_BASE_URL, then NEXT_PUBLIC_API_URL; never allow localhost in production.
    const candidates = [apiBaseUrl, publicApiUrl].filter(
      (value): value is string =>
        typeof value === 'string' && value.length > 0 && !isLocalhost(value),
    );
    if (candidates.length > 0) {
      return candidates[0].replace(/\/+$/, '');
    }
    throw new Error(
      'API_BASE_URL (or NEXT_PUBLIC_API_URL) must be configured to a non-localhost URL in production',
    );
  }

  const selected = apiBaseUrl || publicApiUrl || 'http://localhost:3001';
  return selected.replace(/\/+$/, '');
}

/**
 * Creates or retrieves a server-only API client pointing to the NestJS backend.
 */
export function getNestApiClient(options?: { timeoutMs?: number }) {
  const baseUrl = getNestApiBaseUrl();
  return createApiClient({
    baseUrl,
    defaultTimeoutMs: options?.timeoutMs ?? 15_000,
  });
}
