import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { VerifiedMembershipGuard } from '../institution-memberships/verified-membership.guard.js';
import {
  StudentDppService,
  type LegacyDppReconcileEntry,
  type UpdateDppStateInput,
} from './services/student-dpp.service.js';
import { StudentPortalService } from './student-portal.service.js';

@Controller('api/student')
@UseGuards(AuthGuard, RolesGuard, VerifiedMembershipGuard)
@Roles('STUDENT')
export class StudentPortalController {
  constructor(
    private readonly portal: StudentPortalService,
    @Optional() private readonly dppService?: StudentDppService,
  ) {}

  @Get('dashboard')
  async dashboard(@Req() request: AuthenticatedRequest) {
    const dashboard = await this.portal.getDashboard(request.user.profileId);

    // The dashboard request has already authenticated the JWT and resolved the
    // database-backed roles. Returning that result avoids making the browser
    // repeat the complete auth pipeline through /api/auth/me before it can
    // request the dashboard.
    return { ...dashboard, session: request.user };
  }

  @Get('tests')
  async getTests(@Req() request: AuthenticatedRequest) {
    return this.portal.getPublishedAssessmentTests(request.user.profileId);
  }

  @Get('test-series')
  async getTestSeries(@Req() request: AuthenticatedRequest) {
    return this.portal.getPublishedTestSeries(request.user.profileId);
  }

  @Get('dpp/states')
  async getDppStates(
    @Req() request: AuthenticatedRequest,
    @Query('questionIds') questionIdsParam?: string,
  ) {
    const questionIds = questionIdsParam
      ? questionIdsParam
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : undefined;
    return this.dppService!.getStates(request.user.profileId, questionIds);
  }

  @Put('dpp/states/:questionId')
  async updateDppState(
    @Req() request: AuthenticatedRequest,
    @Param('questionId', new ParseUUIDPipe({ version: '4' })) questionId: string,
    @Body() body: UpdateDppStateInput,
  ) {
    return this.dppService!.updateState(
      request.user.profileId,
      questionId,
      body ?? {},
    );
  }

  @Post('dpp/reconcile')
  async reconcileDppStates(
    @Req() request: AuthenticatedRequest,
    @Body() body: { entries?: LegacyDppReconcileEntry[] },
  ) {
    return this.dppService!.reconcileLegacyStates(
      request.user.profileId,
      body?.entries ?? [],
    );
  }
}
