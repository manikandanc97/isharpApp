import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { resolveClientIp } from '../../audit-logs/audit-log.sanitizer.js';

export const RATE_LIMIT_KEY = 'isharp:rate_limit';
const MAX_BUCKETS = 5_000;

export type RateLimitConfig = {
  limit: number;
  windowMs: number;
};

export const RateLimit = (limit: number, windowMs = 60_000) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowMs } satisfies RateLimitConfig);

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const config = this.reflector.getAllAndOverride<RateLimitConfig>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!config) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const ip = resolveClientIp(request) ?? 'unknown';
    const routeKey = `${request.method}:${request.baseUrl || ''}${request.path || ''}`;
    const key = `${routeKey}:${ip}`;
    const now = Date.now();

    const entry = this.buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + config.windowMs });
    } else {
      entry.count += 1;
      if (entry.count > config.limit) {
        const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        if (typeof response?.setHeader === 'function') {
          response.setHeader('Retry-After', String(retryAfter));
        }
        throw new HttpException(
          'Too many requests. Please try again later.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    if (this.buckets.size > MAX_BUCKETS) {
      for (const [bucketKey, bucket] of this.buckets.entries()) {
        if (bucket.resetAt <= now) this.buckets.delete(bucketKey);
      }
      while (this.buckets.size > MAX_BUCKETS) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey === undefined) break;
        this.buckets.delete(oldestKey);
      }
    }

    return true;
  }
}
