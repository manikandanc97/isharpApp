import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  buildQuestionMediaProxyUrl,
  isCanonicalQuestionMediaPath,
} from './question-media-path.util.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 8192;
const MAX_IMAGE_PIXELS = 25_000_000;

const EXPECTED_MIME_BY_EXT: Record<string, 'image/jpeg' | 'image/png' | 'image/webp'> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function extractImageDimensions(
  buffer: Buffer,
  mime: 'image/jpeg' | 'image/png' | 'image/webp',
): { width: number; height: number } | null {
  if (mime === 'image/png') {
    if (buffer.length < 24 || buffer.toString('ascii', 12, 16) !== 'IHDR') {
      return null;
    }
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return { width, height };
  }

  if (mime === 'image/webp') {
    if (buffer.length < 30) return null;
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      return { width, height };
    }
    if (chunk === 'VP8 ' && buffer.length >= 30 && buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return { width, height };
    }
    if (chunk === 'VP8L' && buffer.length >= 25 && buffer[20] === 0x2f) {
      const bits = buffer.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { width, height };
    }
    return null;
  }

  // JPEG: scan for SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segLen = buffer.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buffer.length) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 7) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return { width, height };
    }
    offset += 2 + segLen;
  }
  return null;
}

export function detectImageSignature(
  buffer: Buffer,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export async function uploadQuestionImage(
  config: ConfigService,
  file?: {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
    size: number;
  },
) {
  if (!file) throw new BadRequestException('Image file is required');
  if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    throw new BadRequestException('Only JPG, PNG and WebP images are allowed');
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new BadRequestException('Image must be 5 MB or smaller');
  }

  const detectedMime = detectImageSignature(file.buffer);
  if (!detectedMime || detectedMime !== file.mimetype) {
    throw new BadRequestException(
      'Invalid image file signature. Only valid JPG, PNG, and WebP images are allowed.',
    );
  }

  const ext = file.originalname.split('.').pop()?.toLowerCase();
  if (ext && EXPECTED_MIME_BY_EXT[ext] && EXPECTED_MIME_BY_EXT[ext] !== detectedMime) {
    throw new BadRequestException('Image file extension does not match file content.');
  }

  const dims = extractImageDimensions(file.buffer, detectedMime);
  if (
    !dims ||
    dims.width <= 0 ||
    dims.height <= 0 ||
    dims.width > MAX_IMAGE_DIMENSION ||
    dims.height > MAX_IMAGE_DIMENSION ||
    dims.width * dims.height > MAX_IMAGE_PIXELS
  ) {
    throw new BadRequestException(
      'Invalid or oversized image dimensions. Maximum allowed is 8192x8192 (25 MP).',
    );
  }

  const baseUrl = config.get<string>('SUPABASE_URL')?.replace(/\/$/, '');
  const serviceKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
  const bucket =
    config.get<string>('QUESTION_MEDIA_BUCKET')?.trim() || 'question-media';

  const extension =
    detectedMime === 'image/jpeg'
      ? 'jpg'
      : detectedMime === 'image/png'
        ? 'png'
        : 'webp';

  const year = new Date().getUTCFullYear();
  const fileId = randomUUID();
  const pathPart = `questions/${year}/${fileId}.${extension}`;

  if (!baseUrl || !serviceKey) {
    throw new ServiceUnavailableException(
      'Question media storage is not configured.',
    );
  }

  try {
    const response = await fetch(
      `${baseUrl}/storage/v1/object/${bucket}/${pathPart}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          'Content-Type': detectedMime,
          'x-upsert': 'false',
        },
        body: new Uint8Array(file.buffer),
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (response.ok) {
      return {
        url: buildQuestionMediaProxyUrl(pathPart, { scope: 'admin' }, bucket)!,
        path: pathPart,
      };
    }
  } catch {
    // Fall through to 503
  }

  throw new ServiceUnavailableException(
    'Question media storage is temporarily unavailable.',
  );
}

export async function fetchPrivateQuestionMedia(
  config: ConfigService,
  objectPath: string,
): Promise<{ buffer: Buffer; contentType: string }> {
  if (!isCanonicalQuestionMediaPath(objectPath)) {
    throw new BadRequestException('Invalid question media path.');
  }

  const baseUrl = config.get<string>('SUPABASE_URL')?.replace(/\/$/, '');
  const serviceKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
  const bucket =
    config.get<string>('QUESTION_MEDIA_BUCKET')?.trim() || 'question-media';

  if (!baseUrl || !serviceKey) {
    throw new ServiceUnavailableException(
      'Question media storage is not configured.',
    );
  }

  let response: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await fetch(
        `${baseUrl}/storage/v1/object/authenticated/${bucket}/${objectPath}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
          },
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (response.status < 500) {
        break;
      }
    } catch {
      response = null;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (!response) {
    throw new ServiceUnavailableException(
      'Question media storage is temporarily unavailable.',
    );
  }

  if (response.status === 404 || response.status === 400) {
    throw new NotFoundException('Question media not found.');
  }
  if (!response.ok) {
    throw new ServiceUnavailableException(
      'Question media storage is temporarily unavailable.',
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const detectedMime = detectImageSignature(buffer);
  if (!detectedMime) {
    throw new BadRequestException('Stored media file is not a valid image.');
  }

  return { buffer, contentType: detectedMime };
}

export async function deletePrivateQuestionMedia(
  config: ConfigService,
  objectPath: string,
): Promise<void> {
  if (!isCanonicalQuestionMediaPath(objectPath)) {
    throw new BadRequestException('Invalid question media path.');
  }

  const baseUrl = config.get<string>('SUPABASE_URL')?.replace(/\/$/, '');
  const serviceKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
  const bucket =
    config.get<string>('QUESTION_MEDIA_BUCKET')?.trim() || 'question-media';

  if (!baseUrl || !serviceKey) {
    throw new ServiceUnavailableException(
      'Question media storage is not configured.',
    );
  }

  try {
    const response = await fetch(
      `${baseUrl}/storage/v1/object/${bucket}/${objectPath}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (response.ok || response.status === 404) {
      return;
    }
  } catch {
    // Fall through to 503
  }

  throw new ServiceUnavailableException(
    'Question media storage is temporarily unavailable.',
  );
}

export async function deletePrivateQuestionMediaBatch(
  config: ConfigService,
  objectPaths: string[],
): Promise<{ deleted: string[]; failed: string[] }> {
  const uniquePaths = Array.from(
    new Set(objectPaths.map((p) => p.trim()).filter(Boolean)),
  );
  if (uniquePaths.length === 0) {
    return { deleted: [], failed: [] };
  }
  for (const objectPath of uniquePaths) {
    if (!isCanonicalQuestionMediaPath(objectPath)) {
      throw new BadRequestException(`Invalid question media path: ${objectPath}`);
    }
  }

  const baseUrl = config.get<string>('SUPABASE_URL')?.replace(/\/$/, '');
  const serviceKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');
  const bucket =
    config.get<string>('QUESTION_MEDIA_BUCKET')?.trim() || 'question-media';

  if (!baseUrl || !serviceKey) {
    throw new ServiceUnavailableException(
      'Question media storage is not configured.',
    );
  }

  try {
    const response = await fetch(`${baseUrl}/storage/v1/object/${bucket}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes: uniquePaths }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      return { deleted: uniquePaths, failed: [] };
    }
  } catch {
    // Fall back to bounded individual deletes below
  }

  const deleted: string[] = [];
  const failed: string[] = [];
  const CONCURRENCY = 10;
  for (let i = 0; i < uniquePaths.length; i += CONCURRENCY) {
    const slice = uniquePaths.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(
      slice.map(async (objectPath) => {
        await deletePrivateQuestionMedia(config, objectPath);
        return objectPath;
      }),
    );
    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        deleted.push(result.value);
      } else {
        failed.push(slice[idx]);
      }
    });
  }

  return { deleted, failed };
}
