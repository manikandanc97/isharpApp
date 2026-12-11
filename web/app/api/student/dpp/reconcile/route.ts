import type { NextRequest } from 'next/server';

import { ApiClientError } from '@/lib/api-client';
import { validateSameOriginRequest } from '@/lib/csrf';
import { getNestApiClient } from '@/lib/nest-api';
import { getRequestAccessToken } from '@/lib/server-access-token';

export async function POST(request: NextRequest) {
  const csrfError = validateSameOriginRequest(request);
  if (csrfError) return csrfError;

  const token = await getRequestAccessToken(request);
  if (!token) {
    return Response.json(
      { message: 'Authentication is required' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json(
      { message: 'Invalid DPP reconciliation payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  try {
    const data = await getNestApiClient().request(
      '/api/student/dpp/reconcile',
      {
        method: 'POST',
        accessToken: token,
        body,
        cache: 'no-store',
      },
    );
    return Response.json(data, {
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch (error) {
    const status =
      error instanceof ApiClientError && [400, 401, 403, 404].includes(error.status)
        ? error.status
        : 503;
    return Response.json(
      {
        message:
          status === 503
            ? 'Student DPP reconciliation service is unavailable'
            : error instanceof Error
              ? error.message
              : 'Failed to reconcile DPP states',
      },
      { status, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
