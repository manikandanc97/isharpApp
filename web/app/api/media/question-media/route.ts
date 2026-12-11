import type { NextRequest } from 'next/server';
import { joinUrl } from '@/lib/api-client';
import { getNestApiBaseUrl } from '@/lib/nest-api';
import { getRequestAccessToken } from '@/lib/server-access-token';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope')?.trim() || '';

  const headers = new Headers();
  if (scope === 'demo' || scope === 'demo-result') {
    const demoSession = request.cookies.get('isharp_demo_session')?.value;
    if (demoSession) {
      headers.set('x-demo-session-token', demoSession);
    }
  } else {
    const token = await getRequestAccessToken(request);
    if (!token) {
      return Response.json(
        { message: 'Authentication is required' },
        { status: 401, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const upstreamUrl = new URL(
      joinUrl(getNestApiBaseUrl(), '/api/media/question-media'),
    );
    searchParams.forEach((value, key) => {
      upstreamUrl.searchParams.set(key, value);
    });

    const upstream = await fetch(upstreamUrl.toString(), {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    if (!upstream.ok) {
      const payload = await upstream.json().catch(() => null);
      return Response.json(
        {
          message:
            (payload as { message?: string } | null)?.message ||
            'Unable to access question media.',
        },
        {
          status: upstream.status,
          headers: { 'Cache-Control': 'no-store, private' },
        },
      );
    }

    const rawType = upstream.headers.get('content-type')?.split(';')[0].trim() || '';
    if (!ALLOWED_IMAGE_MIMES.has(rawType)) {
      return Response.json(
        { message: 'Invalid question media content type.' },
        { status: 502, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }

    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': rawType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store, max-age=0',
        'Content-Security-Policy': "default-src 'none'",
      },
    });
  } catch {
    return Response.json(
      { message: 'Question media storage is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
