import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  resolveClientIp,
  resolveRequestId,
} from '../audit-logs/audit-log.sanitizer.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit-logs/audit-log.types.js';
import type { AuthenticatedRequest } from './auth-user.js';
import { AuthGuard } from './auth.guard.js';

const LOGIN_FAIL_WINDOW_MS = 60_000;
const LOGIN_FAIL_MAX_PER_WINDOW = 10;

@Controller('api/auth')
export class AuthController {
  private readonly failedAttempts = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly auditLogService: AuditLogService) {}

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return request.user;
  }

  @Post('login-audit')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async recordLogin(@Req() request: AuthenticatedRequest) {
    const user = request.user;
    const isAdmin =
      user.roles.includes('ADMIN') || user.roles.includes('SUPERADMIN');
    if (!isAdmin) return;

    await this.auditLogService.recordSecurityEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGIN,
      module: AUDIT_MODULES.AUTH,
      targetEntityType: 'AdminSession',
      targetEntityId: user.profileId,
      targetEntityName: user.email || user.displayName,
      details: `Administrator ${user.email || user.displayName} signed in.`,
      context: {
        ipAddress: resolveClientIp(request),
        requestId: resolveRequestId(request),
      },
    });
  }

  @Post('logout-audit')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async recordLogout(@Req() request: AuthenticatedRequest) {
    const user = request.user;
    const isAdmin =
      user.roles.includes('ADMIN') || user.roles.includes('SUPERADMIN');
    if (!isAdmin) return;

    await this.auditLogService.recordSecurityEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGOUT,
      module: AUDIT_MODULES.AUTH,
      targetEntityType: 'AdminSession',
      targetEntityId: user.profileId,
      targetEntityName: user.email || user.displayName,
      details: `Administrator ${user.email || user.displayName} signed out.`,
      context: {
        ipAddress: resolveClientIp(request),
        requestId: resolveRequestId(request),
      },
    });
  }

  @Post('login-failed')
  @HttpCode(HttpStatus.NO_CONTENT)
  async recordFailedLogin(@Req() request: Request, @Body() body: unknown) {
    const ip = resolveClientIp(request) || 'unknown';
    const now = Date.now();
    const bucket = this.failedAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      this.failedAttempts.set(ip, { count: 1, resetAt: now + LOGIN_FAIL_WINDOW_MS });
    } else {
      bucket.count += 1;
      if (bucket.count > LOGIN_FAIL_MAX_PER_WINDOW) {
        throw new HttpException(
          'Too many failed login audit requests.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    if (this.failedAttempts.size > 1000) {
      for (const [key, entry] of this.failedAttempts.entries()) {
        if (entry.resetAt <= now) this.failedAttempts.delete(key);
      }
    }

    const input =
      body && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const email =
      typeof input.email === 'string' && input.email.trim()
        ? input.email.trim().toLowerCase().slice(0, 320)
        : 'unknown@isharpacademy.in';
    const reason =
      typeof input.reason === 'string' && input.reason.trim()
        ? input.reason.trim().slice(0, 120)
        : 'Invalid credentials';

    await this.auditLogService.recordSecurityEvent({
      actorEmailOverride: email,
      actorNameOverride: email.split('@')[0] || 'Unknown',
      actorRoleOverride: 'ADMIN',
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      module: AUDIT_MODULES.AUTH,
      targetEntityType: 'AdminSession',
      targetEntityName: email,
      details: `Failed administrator login attempt for ${email} (${reason}).`,
      status: 'FAILED',
      context: {
        ipAddress: ip === 'unknown' ? null : ip,
        requestId: resolveRequestId(request),
      },
    });
  }
}
