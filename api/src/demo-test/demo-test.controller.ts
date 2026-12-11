import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { resolveClientIp } from '../audit-logs/audit-log.sanitizer.js';
import { DemoOtpService } from './demo-otp.service.js';
import { DemoTestConfigurationService } from './demo-test-configuration.service.js';
import { SlidingWindowRateLimiter } from './demo-test-rate-limit.helper.js';
import {
  parseOtpRequestDto,
  parseOtpResendDto,
  parseOtpVerifyDto,
  parseSaveDemoAnswerDto,
  parseStartDemoAttemptDto,
  parseSubmitDemoAttemptDto,
  parseTrackCtaDto,
} from './dto/demo-test.validators.js';
import { DemoTestService } from './demo-test.service.js';

export const DEMO_SESSION_COOKIE = 'isharp_demo_session';

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        // Ignore malformed percent-encoded cookie values
      }
    }
  }
  return out;
}

@Controller('api/demo')
export class DemoTestController {
  private readonly startLimiter = new SlidingWindowRateLimiter(20, 60_000);
  private readonly submitLimiter = new SlidingWindowRateLimiter(30, 60_000);

  constructor(
    private readonly demoTestService: DemoTestService,
    private readonly configuration: DemoTestConfigurationService,
    private readonly demoOtpService: DemoOtpService,
  ) {}

  private extractSessionToken(req: Request): string | null {
    const headerToken = req.headers['x-demo-session-token'];
    if (typeof headerToken === 'string' && headerToken.trim()) {
      return headerToken.trim();
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    return cookies[DEMO_SESSION_COOKIE] ?? null;
  }

  private setSessionCookie(res: Response, token: string, expiresAtIso: string) {
    const isProd = process.env.NODE_ENV === 'production';
    const maxAge = Math.max(
      60_000,
      new Date(expiresAtIso).getTime() - Date.now(),
    );
    res.cookie(DEMO_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge,
    });
  }

  private clearSessionCookie(res: Response) {
    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie(DEMO_SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    });
  }

  private getRequestIp(req: Request): string {
    return resolveClientIp(req) ?? 'unknown';
  }

  private async requireVerifiedSession(req: Request) {
    const token = this.extractSessionToken(req);
    const session = await this.demoOtpService.resolveSession(token);
    if (!session) {
      throw new UnauthorizedException(
        'Mobile OTP verification is required to access the Demo Test.',
      );
    }
    return session;
  }

  @Get('config')
  async getConfiguration() {
    const [config, otpStatus] = await Promise.all([
      this.configuration.get(false),
      Promise.resolve(this.demoOtpService.getPublicOtpStatus()),
    ]);
    return {
      ...config,
      otpStatus,
    };
  }

  @Get('session')
  async getSession(@Req() req: Request) {
    const otpStatus = this.demoOtpService.getPublicOtpStatus();
    const session = await this.demoOtpService.resolveSession(
      this.extractSessionToken(req),
    );
    if (!session) {
      return {
        authenticated: false,
        otpStatus,
      };
    }
    return {
      authenticated: true,
      otpStatus,
      session: {
        expiresAt: session.expiresAt,
        verificationMethod: session.verificationMethod,
        marketingConsent: session.marketingConsent,
      },
    };
  }

  @Post('otp/request')
  requestOtp(@Req() req: Request, @Body() body: unknown) {
    const dto = parseOtpRequestDto(body);
    return this.demoOtpService.requestOtp({
      phone: dto.phone,
      marketingConsent: dto.marketingConsent,
      requestIp: this.getRequestIp(req),
    });
  }

  @Post('otp/resend')
  resendOtp(@Req() req: Request, @Body() body: unknown) {
    const dto = parseOtpResendDto(body);
    return this.demoOtpService.resendOtp({
      challengeId: dto.challengeId,
      requestIp: this.getRequestIp(req),
    });
  }

  @Post('otp/verify')
  async verifyOtp(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    const dto = parseOtpVerifyDto(body);
    const result = await this.demoOtpService.verifyOtp({
      challengeId: dto.challengeId,
      otp: dto.otp,
      marketingConsent: dto.marketingConsent,
      requestIp: this.getRequestIp(req),
    });

    this.setSessionCookie(res, result.sessionToken, result.expiresAt);
    return result;
  }

  @Post('session/logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.demoOtpService.revokeSession(this.extractSessionToken(req));
    this.clearSessionCookie(res);
    return { cleared: true };
  }

  @Post('attempts')
  async startAttempt(@Req() req: Request, @Body() body: unknown) {
    const session = await this.requireVerifiedSession(req);
    const ip = this.getRequestIp(req);
    this.startLimiter.consume(`${session.visitorId}:${ip}`);

    return this.demoTestService.startAttempt({
      visitorId: session.visitorId,
      leadId: session.leadId,
      input: parseStartDemoAttemptDto(body),
    });
  }

  @Get('attempts/active')
  async getActiveAttempt(@Req() req: Request) {
    const session = await this.requireVerifiedSession(req);
    return this.demoTestService.getActiveAttemptForVisitor(session.visitorId);
  }

  @Get('attempts/:id')
  async getAttempt(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: Request,
  ) {
    const session = await this.requireVerifiedSession(req);
    return this.demoTestService.getAttemptForClient(id, session.visitorId, false);
  }

  @Patch('attempts/:id/answer')
  async saveAnswer(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    const session = await this.requireVerifiedSession(req);
    return this.demoTestService.saveAnswer(
      id,
      session.visitorId,
      parseSaveDemoAnswerDto(body),
    );
  }

  @Post('attempts/:id/submit')
  async submitAttempt(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: Request,
    @Body() body?: unknown,
  ) {
    const session = await this.requireVerifiedSession(req);
    const ip = this.getRequestIp(req);
    this.submitLimiter.consume(`${session.visitorId}:${ip}`);
    const dto = parseSubmitDemoAttemptDto(body);
    return this.demoTestService.submitAttempt(id, session.visitorId, dto.answers);
  }

  @Post('attempts/:id/abandon')
  async abandonAttempt(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: Request,
  ) {
    const session = await this.requireVerifiedSession(req);
    return this.demoTestService.abandonAttempt(id, session.visitorId);
  }

  @Post('events/cta')
  async trackCta(@Req() req: Request, @Body() body: unknown) {
    const session = await this.requireVerifiedSession(req);
    const dto = parseTrackCtaDto(body);
    return this.demoTestService.trackCtaEvent(
      session.visitorId,
      dto.ctaName,
      dto.attemptId,
    );
  }
}
