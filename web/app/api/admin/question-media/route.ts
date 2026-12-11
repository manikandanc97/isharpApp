import type { NextRequest } from 'next/server';
import sharp from 'sharp';
import { joinUrl } from '@/lib/api-client';
import { getNestApiBaseUrl } from '@/lib/nest-api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { requireQuestionBankAdminToken } from '@/lib/server-access-token';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 8192;
const MAX_IMAGE_PIXELS = 25_000_000;

const EXPECTED_MIME_BY_EXT: Record<string, 'image/jpeg' | 'image/png' | 'image/webp'> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const EXPECTED_FORMAT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function detectImageMagicBytes(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export async function POST(request: NextRequest) {
  const rateLimited = enforceRateLimit(request, 'admin:question-media', 30, 60_000);
  if (rateLimited) return rateLimited;

  const auth = await requireQuestionBankAdminToken(request);
  if (!auth.ok) return auth.response;
  const token = auth.token;

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return Response.json(
      { message: 'Image file is required' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.type)) {
    return Response.json(
      { message: 'Only JPG, PNG, and WebP images are allowed.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return Response.json(
      { message: 'Image must be 5 MB or smaller.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detectedMime = detectImageMagicBytes(bytes);
  if (!detectedMime || detectedMime !== file.type || EXPECTED_MIME_BY_EXT[ext] !== detectedMime) {
    return Response.json(
      { message: 'Invalid image file signature or extension mismatch.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  try {
    const meta = await sharp(bytes, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (
      meta.format !== EXPECTED_FORMAT_BY_MIME[detectedMime] ||
      width <= 0 ||
      height <= 0 ||
      width > MAX_IMAGE_DIMENSION ||
      height > MAX_IMAGE_DIMENSION ||
      width * height > MAX_IMAGE_PIXELS
    ) {
      return Response.json(
        { message: 'Image dimensions or format are invalid.' },
        { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
      );
    }
  } catch {
    return Response.json(
      { message: 'Malformed or corrupted image file.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  try {
    const upstream = new FormData();
    upstream.set('file', new File([bytes], `upload.${ext}`, { type: detectedMime }));
    const response = await fetch(
      joinUrl(getNestApiBaseUrl(), '/api/admin/question-media'),
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: upstream,
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
      },
    );
    const payload = await response.json().catch(() => null);
    if (response.ok && payload?.url) {
      return Response.json(payload, {
        status: 200,
        headers: { 'Cache-Control': 'no-store, private' },
      });
    }
    return Response.json(
      {
        message:
          (payload as { message?: string } | null)?.message ||
          'Question media storage is temporarily unavailable.',
      },
      {
        status: response.status >= 400 && response.status < 600 ? response.status : 503,
        headers: { 'Cache-Control': 'no-store, private' },
      },
    );
  } catch {
    return Response.json(
      { message: 'Question media storage is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const rateLimited = enforceRateLimit(request, 'admin:question-media:delete', 60, 60_000);
  if (rateLimited) return rateLimited;

  const auth = await requireQuestionBankAdminToken(request);
  if (!auth.ok) return auth.response;
  const token = auth.token;

  const { searchParams } = new URL(request.url);
  const mediaPath = searchParams.get('path')?.trim() || '';
  if (!mediaPath) {
    return Response.json(
      { message: 'Question media path is required.' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  try {
    const upstreamUrl = new URL(
      joinUrl(getNestApiBaseUrl(), '/api/admin/question-media'),
    );
    upstreamUrl.searchParams.set('path', mediaPath);
    const response = await fetch(upstreamUrl.toString(), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => null);
    return Response.json(
      payload ?? { message: 'Unable to delete question media.' },
      {
        status: response.status,
        headers: { 'Cache-Control': 'no-store, private' },
      },
    );
  } catch {
    return Response.json(
      { message: 'Question media storage is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}
