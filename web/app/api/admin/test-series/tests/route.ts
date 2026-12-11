import type { NextRequest } from 'next/server';

import { ApiClientError } from '@/lib/api-client';
import { getNestApiClient } from '@/lib/nest-api';
import { getRequestAccessToken } from '@/lib/server-access-token';

async function proxyTestsCollection(request: NextRequest) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return Response.json({ message: 'Authentication is required' }, { status: 401 });
  }

  const search = request.nextUrl.search;
  const body =
    request.method === 'POST'
      ? await request.json().catch(() => undefined)
      : undefined;

  try {
    const payload = await getNestApiClient().request(
      `/api/admin/test-series/tests${search}`,
      {
        method: request.method,
        accessToken: token,
        body,
        cache: 'no-store',
      },
    );
    return Response.json(payload, {
      status: request.method === 'POST' ? 201 : 200,
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch (error) {
    const upstreamStatus = error instanceof ApiClientError ? error.status : 503;
    const status =
      upstreamStatus >= 400 && upstreamStatus <= 599 ? upstreamStatus : 503;
    return Response.json(
      {
        message:
          error instanceof Error ? error.message : 'Test series service is unavailable',
      },
      { status, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}

export const GET = proxyTestsCollection;
export const POST = proxyTestsCollection;
