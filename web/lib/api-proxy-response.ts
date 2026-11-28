import { NextResponse } from 'next/server';
import { ApiClientError } from './api-client';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, private',
} as const;

export function proxyJsonResponse(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: PRIVATE_NO_STORE_HEADERS,
  });
}

export function proxyErrorResponse(
  error: unknown,
  fallbackMessage = 'Service is temporarily unavailable',
) {
  const upstreamStatus = error instanceof ApiClientError ? error.status : 503;
  const status =
    upstreamStatus >= 400 && upstreamStatus <= 599 ? upstreamStatus : 503;
  const message =
    error instanceof Error && error.message ? error.message : fallbackMessage;

  return NextResponse.json(
    { message },
    { status, headers: PRIVATE_NO_STORE_HEADERS },
  );
}

/**
 * Maps upstream NestJS /api/auth/me errors to accurate, sanitized HTTP statuses
 * and user-facing messages instead of collapsing all failures into 503.
 */
export function authProxyErrorResponse(
  error: unknown,
  context: string,
) {
  const rawStatus = error instanceof ApiClientError ? error.status : 503;
  const rawMessage = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[${context}] Upstream auth error (status=${rawStatus}): ${rawMessage}`);

  let status: number;
  let message: string;
  let code: string | undefined;

  if (rawStatus === 401) {
    status = 401;
    message = 'Session has expired. Please sign in again.';
    code = 'SESSION_EXPIRED';
  } else if (rawStatus === 403) {
    status = 403;
    message = 'This account is not authorized.';
  } else if (rawStatus === 400) {
    status = 400;
    message = 'Invalid authorization request.';
  } else if (rawStatus === 409) {
    status = 409;
    message =
      error instanceof ApiClientError && error.message
        ? error.message
        : 'Account profile conflict. Please contact support.';
  } else if (rawStatus === 429) {
    status = 429;
    message = 'Too many sign-in attempts. Please wait a minute and try again.';
  } else if (rawStatus === 408 || rawStatus === 504) {
    status = 504;
    message = 'The authorization request timed out. Please try again.';
  } else if (rawStatus === 0 || rawStatus === 502) {
    status = 502;
    message = 'The authorization service is temporarily unavailable. Please try again.';
  } else if (rawStatus === 503) {
    status = 503;
    message = 'The authorization service is temporarily unavailable. Please try again.';
  } else if (rawStatus >= 500 && rawStatus <= 599) {
    status = 500;
    message = 'An unexpected authorization error occurred. Please try again.';
  } else {
    status = 503;
    message = 'The authorization service is temporarily unavailable. Please try again.';
  }

  return NextResponse.json(
    { message, ...(code ? { code } : {}) },
    { status, headers: PRIVATE_NO_STORE_HEADERS },
  );
}
