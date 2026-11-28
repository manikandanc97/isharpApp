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
