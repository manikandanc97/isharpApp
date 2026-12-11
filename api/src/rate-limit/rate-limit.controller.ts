import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { isValidInternalAuthAuditSecret } from '../auth/internal-auth-secret.js';
import { RateLimitService } from './rate-limit.service.js';

interface ConsumeBody {
  scope: string;
  identifier: string;
  limit: number;
  windowMs: number;
}

const SCOPE_REGEX = /^[a-z0-9:_-]{2,64}$/;

function parseConsumeBody(body: unknown): ConsumeBody {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Invalid rate limit payload.');
  }
  const input = body as Record<string, unknown>;
  const scope = typeof input.scope === 'string' ? input.scope.trim() : '';
  const identifier =
    typeof input.identifier === 'string' ? input.identifier.trim() : '';
  const limit = Number(input.limit);
  const windowMs = Number(input.windowMs);

  if (!SCOPE_REGEX.test(scope)) {
    throw new BadRequestException('Invalid rate limit scope.');
  }
  if (!identifier || identifier.length > 320) {
    throw new BadRequestException('Invalid rate limit identifier.');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 10_000) {
    throw new BadRequestException('Invalid rate limit threshold.');
  }
  if (!Number.isInteger(windowMs) || windowMs < 1_000 || windowMs > 86_400_000) {
    throw new BadRequestException('Invalid rate limit window.');
  }

  return { scope, identifier, limit, windowMs };
}

@Controller('api/internal/rate-limit')
export class RateLimitController {
  constructor(private readonly rateLimitService: RateLimitService) {}

  @Post('consume')
  @HttpCode(HttpStatus.OK)
  async consume(@Req() request: Request, @Body() body: unknown) {
    if (
      !isValidInternalAuthAuditSecret(request.headers['x-internal-auth-secret'])
    ) {
      throw new UnauthorizedException('Unauthorized internal rate-limit request.');
    }

    const dto = parseConsumeBody(body);
    return this.rateLimitService.consume(dto);
  }
}
