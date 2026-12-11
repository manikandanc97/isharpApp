import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { SanitizeBodyPipe } from './sanitize-body.pipe.js';

describe('SanitizeBodyPipe', () => {
  const pipe = new SanitizeBodyPipe();

  it('strips __proto__, constructor, and prototype keys recursively', () => {
    const payload = JSON.parse(
      '{"name":"Physics","__proto__":{"isAdmin":true},"nested":{"constructor":{"x":1},"prototype":{"y":2},"ok":true}}',
    );
    const result = pipe.transform(payload, { type: 'body' }) as Record<string, unknown>;
    expect(result.name).toBe('Physics');
    expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(false);
    const nested = result.nested as Record<string, unknown>;
    expect(nested.ok).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(nested, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(nested, 'prototype')).toBe(false);
  });

  it('rejects excessively deeply nested payloads', () => {
    let deep: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 20; i++) {
      deep = { child: deep };
    }
    expect(() => pipe.transform(deep, { type: 'body' })).toThrow(BadRequestException);
  });
});
