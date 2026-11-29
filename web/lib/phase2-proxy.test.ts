import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApiClientError } from './api-client';
import { proxyErrorResponse, proxyJsonResponse } from './api-proxy-response';

describe('Phase 2 Next.js Proxy Response Consistency', () => {
  it('maps network status 0 ApiClientError to 503 Service Unavailable with no-store headers', async () => {
    const res = proxyErrorResponse(new ApiClientError('API request failed', 0));
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store, private');
    const body = await res.json();
    expect(body.message).toBe('API request failed');
  });

  it('preserves 4xx and 5xx upstream status codes and sets private no-store headers', async () => {
    const res = proxyErrorResponse(new ApiClientError('Forbidden', 403));
    expect(res.status).toBe(403);
    expect(res.headers.get('Cache-Control')).toBe('no-store, private');

    const ok = proxyJsonResponse({ ok: true }, 201);
    expect(ok.status).toBe(201);
    expect(ok.headers.get('Cache-Control')).toBe('no-store, private');
  });

  it('catch-all admin proxy preserves auth, methods, query params, bodies, and no-store headers', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../app/api/admin/[...path]/route.ts'),
      'utf8',
    );
    expect(src).toContain('getRequestAccessToken(request)');
    expect(src).toContain('status: 401');
    expect(src).toContain('request.nextUrl.search');
    expect(src).toContain("['POST', 'PATCH', 'PUT'].includes(request.method)");
    expect(src).toContain("cache: 'no-store'");
    expect(src).toContain("'Cache-Control': 'no-store, private'");
    expect(src).toContain('export const GET = proxy;');
    expect(src).toContain('export const POST = proxy;');
    expect(src).toContain('export const PATCH = proxy;');
    expect(src).toContain('export const PUT = proxy;');
    expect(src).toContain('export const DELETE = proxy;');
  });
});
