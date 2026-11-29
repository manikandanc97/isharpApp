import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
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
import { DemoLeadsService, type UpdateDemoLeadInput } from './demo-leads.service.js';
import { DemoTestConfigurationService } from './demo-test-configuration.service.js';

@Controller('api/admin/demo-test')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class DemoTestAdminController {
  constructor(
    private readonly configuration: DemoTestConfigurationService,
    private readonly demoLeads: DemoLeadsService,
    private readonly auditLogService: AuditLogService,
  ) {}

  private context(req: AuthenticatedRequest) {
    return {
      ipAddress: resolveClientIp(req),
      requestId: resolveRequestId(req),
    };
  }

  @Get()
  getSettings() {
    return this.configuration.get(true);
  }

  @Patch()
  async updateSettings(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const updated = await this.configuration.update(body, req.user.profileId);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CONFIGURATION_CHANGE,
      module: AUDIT_MODULES.DEMO_TEST,
      targetEntityType: 'DemoTestConfiguration',
      targetEntityId: 'default',
      targetEntityName: 'Demo Test Settings',
      details: 'Updated demo test configuration.',
      context: this.context(req),
    });
    return updated;
  }

  @Get('leads/stats')
  getLeadStats() {
    return this.demoLeads.getStats();
  }

  @Get('leads')
  listLeads(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('query') query?: string,
    @Query('followUpStatus') followUpStatus?: string,
    @Query('consent') consent?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.demoLeads.listLeads({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      query,
      followUpStatus,
      consent,
      from,
      to,
    });
  }

  @Get('leads/:id/attempts')
  getLeadAttempts(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.demoLeads.getLeadAttempts(id);
  }

  @Patch('leads/:id')
  async updateLeadFollowUp(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateDemoLeadInput,
  ) {
    const updated = await this.demoLeads.updateLeadFollowUp(
      id,
      body,
      req.user.profileId,
    );
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.DEMO_TEST,
      targetEntityType: 'DemoLead',
      targetEntityId: id,
      details: `Updated demo lead follow-up status${body?.followUpStatus ? ` to ${body.followUpStatus}` : ''}.`,
      newValues: body?.followUpStatus
        ? { followUpStatus: body.followUpStatus }
        : null,
      context: this.context(req),
    });
    return updated;
  }

  @Delete('leads/:id')
  async deleteLead(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const res = await this.demoLeads.deleteLead(id, req.user.profileId);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.DELETE,
      module: AUDIT_MODULES.DEMO_TEST,
      targetEntityType: 'DemoLead',
      targetEntityId: id,
      details: `Deleted demo lead ${id}.`,
      context: this.context(req),
    });
    return res;
  }
}
