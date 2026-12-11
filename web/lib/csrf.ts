import type { NextRequest } from 'next/server';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return null;
  }
}

export function getExpectedRequestOrigins(
  request: Pick<Request, 'headers' | 'url'>,
): Set<string> {
  const allowed = new Set<string>();

  const urlOrigin = normalizeOrigin(request.url);
  if (urlOrigin) allowed.add(urlOrigin);

  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const host = forwardedHost || request.headers.get('host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  const proto =
    forwardedProto === 'https' || forwardedProto === 'http'
      ? forwardedProto
      : urlOrigin?.startsWith('https:')
        ? 'https'
        : 'http';

  if (host) {
    const hostOrigin = normalizeOrigin(`${proto}://${host}`);
    if (hostOrigin) allowed.add(hostOrigin);
  }

  for (const envVal of [
    process.env.FRONTEND_LOCAL_ORIGIN,
    process.env.FRONTEND_PRODUCTION_ORIGIN,
  ]) {
    if (!envVal) continue;
    for (const part of envVal.split(',')) {
      const origin = normalizeOrigin(part);
      if (origin) allowed.add(origin);
    }
  }

  return allowed;
}

/**
 * Validates that state-changing cookie-authenticated requests originate from
 * the same origin (CSRF protection). Returns a 403 Response if invalid, or null if valid.
 */
export function validateSameOriginRequest(
  request: NextRequest | Request,
): Response | null {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return null;
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return Response.json(
      { message: 'Cross-site state-changing requests are not allowed.' },
      { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');
  const candidateOrigin = originHeader
    ? normalizeOrigin(originHeader)
    : refererHeader
      ? normalizeOrigin(refererHeader)
      : null;

  // If an Origin or Referer header is present, it must match an expected origin.
  if (originHeader !== null || refererHeader !== null) {
    if (!candidateOrigin) {
      return Response.json(
        { message: 'Invalid request origin.' },
        { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }
    const allowedOrigins = getExpectedRequestOrigins(request);
    if (!allowedOrigins.has(candidateOrigin)) {
      return Response.json(
        { message: 'Request origin is not authorized.' },
        { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }
  }

  return null;
}
