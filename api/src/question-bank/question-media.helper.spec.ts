import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import {
  deletePrivateQuestionMediaBatch,
  detectImageSignature,
  uploadQuestionImage,
} from './question-media.helper.js';

describe('question-media security', () => {
  it('detects valid JPEG, PNG, and WebP magic bytes and rejects disguised files', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = Buffer.from('RIFF1234WEBPxxxx');
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    expect(detectImageSignature(jpeg)).toBe('image/jpeg');
    expect(detectImageSignature(png)).toBe('image/png');
    expect(detectImageSignature(webp)).toBe('image/webp');
    expect(detectImageSignature(html)).toBeNull();
    expect(detectImageSignature(svg)).toBeNull();
  });

  it('rejects disguised HTML/SVG uploaded with image/png mimetype', async () => {
    const config = { get: vi.fn() } as unknown as ConfigService;
    await expect(
      uploadQuestionImage(config, {
        buffer: Buffer.from('<html><script>alert(1)</script></html>'),
        mimetype: 'image/png',
        originalname: 'evil.png',
        size: 38,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns 503 ServiceUnavailableException when storage is not configured (no unsafe local fallback)', async () => {
    const config = { get: vi.fn().mockReturnValue(undefined) } as unknown as ConfigService;
    // Valid 1x1 PNG header (signature + IHDR chunk)
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x02, 0x00, 0x00, 0x00,
    ]);

    await expect(
      uploadQuestionImage(config, {
        buffer: png,
        mimetype: 'image/png',
        originalname: 'diagram.png',
        size: png.length,
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('rejects extension-to-MIME mismatches and oversized image dimensions', async () => {
    const config = { get: vi.fn() } as unknown as ConfigService;
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x02, 0x00, 0x00, 0x00,
    ]);
    await expect(
      uploadQuestionImage(config, {
        buffer: validPng,
        mimetype: 'image/png',
        originalname: 'spoofed.jpg',
        size: validPng.length,
      }),
    ).rejects.toThrow(BadRequestException);

    // 10000x10000 PNG bomb header
    const bombPng = Buffer.from(validPng);
    bombPng.writeUInt32BE(10000, 16);
    bombPng.writeUInt32BE(10000, 20);
    await expect(
      uploadQuestionImage(config, {
        buffer: bombPng,
        mimetype: 'image/png',
        originalname: 'bomb.png',
        size: bombPng.length,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('batch-deletes >60 orphaned media objects in a single Supabase Storage request', async () => {
    const paths = Array.from(
      { length: 75 },
      (_, i) => `questions/2026/11111111-1111-4111-8111-${String(i).padStart(12, '0')}.png`,
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(paths.map((name) => ({ name }))), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const config = {
      get: vi.fn((key: string) => {
        if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
        if (key === 'SUPABASE_SERVICE_ROLE_KEY') return 'service-role-key';
        if (key === 'QUESTION_MEDIA_BUCKET') return 'question-media';
        return undefined;
      }),
    } as unknown as ConfigService;

    const result = await deletePrivateQuestionMediaBatch(config, paths);
    expect(result.deleted).toHaveLength(75);
    expect(result.failed).toEqual([]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.supabase.co/storage/v1/object/question-media',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ prefixes: paths }),
      }),
    );
    fetchSpy.mockRestore();
  });
});
