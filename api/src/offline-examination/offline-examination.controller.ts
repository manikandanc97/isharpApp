import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { optionalUuid } from '../common/utils/request-validation.util.js';
import {
  parseCreateOfflineSessionDto,
  parseEnterOfflineAnswersDto,
  parseRecordAttendanceDto,
  parseUpdateOfflineSessionDto,
} from './dto/offline-examination.validators.js';
import { OfflineExaminationService } from './offline-examination.service.js';

@Controller('api/admin/offline-exams')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class OfflineExaminationController {
  constructor(private readonly service: OfflineExaminationService) {}

  @Post('sessions')
  createSession(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.service.createSession(
      req.user.profileId,
      parseCreateOfflineSessionDto(body),
    );
  }

  @Get('sessions')
  listSessions(@Query('testId') testId?: string) {
    return this.service.listSessions(optionalUuid(testId, 'testId'));
  }

  @Get('sessions/:sessionId')
  getSessionById(
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
  ) {
    return this.service.getSessionById(sessionId);
  }

  @Patch('sessions/:sessionId')
  updateSession(
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @Body() body: unknown,
  ) {
    return this.service.updateSession(
      sessionId,
      parseUpdateOfflineSessionDto(body),
    );
  }

  @Post('sessions/:sessionId/attendance')
  recordAttendance(
    @Req() req: AuthenticatedRequest,
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @Body() body: unknown,
  ) {
    return this.service.recordAttendance(
      req.user.profileId,
      sessionId,
      parseRecordAttendanceDto(body),
    );
  }

  @Post('sessions/:sessionId/enter-answers')
  enterAnswers(
    @Req() req: AuthenticatedRequest,
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @Body() body: unknown,
  ) {
    return this.service.enterOfflineAnswers(
      req.user.profileId,
      sessionId,
      parseEnterOfflineAnswersDto(body),
    );
  }
}
