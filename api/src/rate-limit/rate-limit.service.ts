import { createHmac, randomBytes } from 'node:crypto';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { resolveInternalAuthAuditSecret } from '../auth/internal-auth-secret.js';

export interface RateLimitConsumeInput {
  scope: string;
  identifier: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
}

interface RawBucketRow {
  count: number | bigint;
  reset_at: Date | string;
}

const DEFAULT_QUERY_DEADLINE_MS = 10_000;
const CLEANUP_EVERY_N_REQUESTS = 50;
const CLEANUP_BATCH_SIZE = 200;
const MAX_KEY_LENGTH = 180;
const DEV_FALLBACK_HMAC_KEY = randomBytes(32).toString('hex');

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private requestCounter = 0;
  private isCleaning = false;

  constructor(private readonly prisma: PrismaService) {}

  private resolveHmacKey(): string {
    const dedicated = process.env.RATE_LIMIT_HASH_SECRET?.trim();
    if (dedicated && dedicated.length >= 16) {
      return dedicated;
    }
    const internal = resolveInternalAuthAuditSecret();
    if (internal) {
      return internal;
    }
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException(
        'Rate limit hashing secret is not configured.',
      );
    }
    return DEV_FALLBACK_HMAC_KEY;
  }

  /**
   * Builds a bounded, privacy-preserving rate-limit bucket key using keyed HMAC-SHA256.
   * Raw emails, phone numbers, IPs, or user IDs are never stored in rate_limit_buckets.
   */
  buildBucketKey(scope: string, identifier: string): string {
    const cleanScope = scope
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9:_-]/g, '_')
      .slice(0, 64);
    const cleanId = identifier.trim().toLowerCase() || 'anonymous';
    const digest = createHmac('sha256', this.resolveHmacKey())
      .update(`${cleanScope}:${cleanId}`)
      .digest('hex')
      .slice(0, 32);
    const key = `${cleanScope}:${digest}`;
    return key.slice(0, MAX_KEY_LENGTH);
  }

  private async runWithDeadline<T>(
    promise: Promise<T>,
    deadlineMs = DEFAULT_QUERY_DEADLINE_MS,
  ): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error('Rate limit database query timed out'));
          }, deadlineMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async consume(input: RateLimitConsumeInput): Promise<RateLimitDecision> {
    const limit = Math.max(1, Math.min(10_000, Math.floor(input.limit)));
    const windowMs = Math.max(
      1_000,
      Math.min(86_400_000, Math.floor(input.windowMs)),
    );
    const key = this.buildBucketKey(input.scope, input.identifier);
    const now = new Date();
    const nextResetAt = new Date(now.getTime() + windowMs);

    try {
      const rows = await this.runWithDeadline(
        this.prisma.$queryRaw<RawBucketRow[]>`
          INSERT INTO "rate_limit_buckets" ("key", "count", "reset_at")
          VALUES (${key}, 1, ${nextResetAt})
          ON CONFLICT ("key") DO UPDATE
          SET
            "count" = CASE
              WHEN "rate_limit_buckets"."reset_at" <= ${now} THEN 1
              ELSE "rate_limit_buckets"."count" + 1
            END,
            "reset_at" = CASE
              WHEN "rate_limit_buckets"."reset_at" <= ${now} THEN ${nextResetAt}
              ELSE "rate_limit_buckets"."reset_at"
            END
          RETURNING "count", "reset_at"
        `,
      );

      const row = rows?.[0];
      if (!row) {
        throw new Error('Rate limit upsert returned no rows');
      }

      const count = Number(row.count);
      const resetAtDate =
        row.reset_at instanceof Date ? row.reset_at : new Date(row.reset_at);
      const allowed = count <= limit;
      const remaining = Math.max(0, limit - count);
      const retryAfterSeconds = allowed
        ? 0
        : Math.max(1, Math.ceil((resetAtDate.getTime() - now.getTime()) / 1000));

      this.maybeTriggerOpportunisticCleanup(now);

      return {
        allowed,
        count,
        limit,
        remaining,
        resetAt: resetAtDate.toISOString(),
        retryAfterSeconds,
      };
    } catch (error) {
      this.logger.error(
        `Distributed rate limiter failed for scope=${input.scope}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
      throw new ServiceUnavailableException(
        'Authentication rate limiting is temporarily unavailable. Please try again shortly.',
      );
    }
  }

  async consumeOrThrow(
    input: RateLimitConsumeInput,
    message = 'Too many requests. Please try again shortly.',
  ): Promise<RateLimitDecision> {
    const decision = await this.consume(input);
    if (!decision.allowed) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message,
          retryAfterSeconds: decision.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return decision;
  }

  private maybeTriggerOpportunisticCleanup(now: Date): void {
    this.requestCounter = (this.requestCounter + 1) % CLEANUP_EVERY_N_REQUESTS;
    if (this.requestCounter !== 0) return;
    void this.cleanupExpiredBuckets(now).catch(() => undefined);
  }

  async cleanupExpiredBuckets(now = new Date()): Promise<number> {
    if (this.isCleaning) return 0;
    this.isCleaning = true;
    try {
      const cutoff = new Date(now.getTime() - 60_000);
      const deleted = await this.runWithDeadline(
        this.prisma.$executeRaw`
          DELETE FROM "rate_limit_buckets"
          WHERE "key" IN (
            SELECT "key" FROM "rate_limit_buckets"
            WHERE "reset_at" <= ${cutoff}
            LIMIT ${CLEANUP_BATCH_SIZE}
          )
        `,
        5_000,
      );
      return Number(deleted);
    } finally {
      this.isCleaning = false;
    }
  }
}
