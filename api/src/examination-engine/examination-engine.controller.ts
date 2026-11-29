import {
  Body,
  Controller,
  Get,
  Ip,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import {
  resolveClientIp,
  resolveRequestId,
} from '../audit-logs/audit-log.sanitizer.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit-logs/audit-log.types.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { VerifiedMembershipGuard } from '../institution-memberships/verified-membership.guard.js';
import {
  parseAnswerKeyAuditDto,
  parseAutosaveAnswerDto,
  parseSubmitAttemptDto,
} from './dto/examination.dto.js';
import { ExaminationEngineService } from './examination-engine.service.js';

@Controller('api/exam')
@UseGuards(AuthGuard)
export class ExaminationEngineController {
  constructor(
    private readonly service: ExaminationEngineService,
    private readonly auditLogService: AuditLogService,
  ) {}

  // --------------------------------------------------------------------------
  // STUDENT EXAMINATION ENDPOINTS
  // --------------------------------------------------------------------------

  @Post('tests/:testId/start')
  @UseGuards(RolesGuard, VerifiedMembershipGuard)
  @Roles('STUDENT', 'ADMIN', 'SUPERADMIN')
  startOrResume(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const isAdmin =
      req.user.roles.includes('ADMIN') || req.user.roles.includes('SUPERADMIN');
    return this.service.startOrResumeAttempt(req.user.profileId, testId, {
      ip,
      userAgent,
      isAdmin,
    });
  }

  @Get('attempts/:attemptId')
  @UseGuards(RolesGuard, VerifiedMembershipGuard)
  @Roles('STUDENT', 'ADMIN', 'SUPERADMIN')
  getAttempt(
    @Req() req: AuthenticatedRequest,
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
  ) {
    return this.service.getAttempt(req.user.profileId, attemptId);
  }

  @Post('attempts/:attemptId/answer')
  @UseGuards(RolesGuard, VerifiedMembershipGuard)
  @Roles('STUDENT', 'ADMIN', 'SUPERADMIN')
  autosaveAnswer(
    @Req() req: AuthenticatedRequest,
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() body: unknown,
  ) {
    return this.service.autosaveAnswer(
      req.user.profileId,
      attemptId,
      parseAutosaveAnswerDto(body),
    );
  }

  @Post('attempts/:attemptId/submit')
  @UseGuards(RolesGuard, VerifiedMembershipGuard)
  @Roles('STUDENT', 'ADMIN', 'SUPERADMIN')
  submitAttempt(
    @Req() req: AuthenticatedRequest,
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() body?: unknown,
  ) {
    return this.service.submitAttempt(
      req.user.profileId,
      attemptId,
      parseSubmitAttemptDto(body),
    );
  }

  @Get('attempts/:attemptId/result')
  @UseGuards(RolesGuard, VerifiedMembershipGuard)
  @Roles('STUDENT', 'ADMIN', 'SUPERADMIN')
  getAttemptResult(
    @Req() req: AuthenticatedRequest,
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
  ) {
    return this.service.getAttemptResult(req.user.profileId, attemptId);
  }

  // --------------------------------------------------------------------------
  // ADMIN AUDIT & RECALCULATION ENDPOINTS
  // --------------------------------------------------------------------------

  @Post('admin/tests/:testId/audit-answer-key')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  async auditAnswerKey(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    const res = await this.service.auditAnswerKeyChange(
      req.user.profileId,
      testId,
      parseAnswerKeyAuditDto(body),
    );
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.RESULTS,
      targetEntityType: 'AssessmentTest',
      targetEntityId: testId,
      details: `Recorded answer-key correction for test ${testId}.`,
      context: {
        ipAddress: resolveClientIp(req),
        requestId: resolveRequestId(req),
      },
    });
    return res;
  }

  @Post('admin/tests/:testId/recalculate')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  async recalculateTestResults(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    const res = await this.service.recalculateTestResults(testId);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.RESET,
      module: AUDIT_MODULES.RESULTS,
      targetEntityType: 'AssessmentTest',
      targetEntityId: testId,
      details: `Recalculated examination results for test ${testId}.`,
      context: {
        ipAddress: resolveClientIp(req),
        requestId: resolveRequestId(req),
      },
    });
    return res;
  }
}
