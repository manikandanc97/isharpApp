import type { NextRequest } from 'next/server';

import { ApiClientError } from '@/lib/api-client';
import { getNestApiClient } from '@/lib/nest-api';
import { getRequestAccessToken } from '@/lib/server-access-token';

export async function GET(request: NextRequest) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return Response.json(
      { message: 'Authentication is required' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const questionIds = request.nextUrl.searchParams.get('questionIds')?.trim();
  const path = questionIds
    ? `/api/student/dpp/states?questionIds=${encodeURIComponent(questionIds)}`
    : '/api/student/dpp/states';

  try {
    const data = await getNestApiClient().request(path, {
      accessToken: token,
      cache: 'no-store',
    });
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
            ? 'Student DPP service is unavailable'
            : error instanceof Error
              ? error.message
              : 'Failed to load DPP states',
      },
      { status, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
