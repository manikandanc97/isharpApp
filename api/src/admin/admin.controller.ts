import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import {
  resolveClientIp,
  resolveRequestId,
} from '../audit-logs/audit-log.sanitizer.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { parsePaginationQuery } from '../common/utils/request-validation.util.js';
import { InstitutionMembershipsService } from '../institution-memberships/institution-memberships.service.js';
import { AdminService } from './admin.service.js';

function auditContext(request: AuthenticatedRequest) {
  return {
    ipAddress: resolveClientIp(request),
    requestId: resolveRequestId(request),
  };
}

@Controller('api/admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly memberships: InstitutionMembershipsService,
  ) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  users(
    @Query('query') query?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination =
      page !== undefined || limit !== undefined
        ? parsePaginationQuery(page, limit, 50, 100)
        : undefined;
    return this.admin.listUsers(query, pagination);
  }

  @Get('internal-students')
  internalStudents(
    @Query('query') query?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination =
      page !== undefined || limit !== undefined
        ? parsePaginationQuery(page, limit, 50, 100)
        : undefined;
    return this.admin.listInternalStudents({
      query,
      page: pagination?.page,
      limit: pagination?.limit,
    });
  }

  @Post('internal-students')
  createInternalStudent(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.admin.createInternalStudent(
      request.user,
      body,
      auditContext(request),
    );
  }

  @Patch('internal-students/:id')
  updateInternalStudent(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateInternalStudent(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Delete('internal-students/:id')
  deleteInternalStudent(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.admin.deleteInternalStudent(
      request.user,
      id,
      auditContext(request),
    );
  }

  @Patch('users/:id/status')
  setUserStatus(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.setUserStatus(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Get('memberships')
  membershipQueue(@Query('status') status?: string) {
    return this.admin.listMemberships(status);
  }

  @Patch('memberships/:id/verification')
  decideMembership(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.memberships.recordManualDecision(request.user, id, body);
  }

  @Patch('memberships/:id/access')
  setStudentAccess(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.setStudentAccess(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Post('memberships/:id/convert-to-internal')
  convertExternalStudent(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.convertExternalStudent(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Get('catalog')
  catalog() {
    return this.admin.catalog();
  }

  @Post('courses')
  createCourse(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.admin.createCourse(request.user, body, auditContext(request));
  }

  @Patch('courses/:id')
  updateCourse(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateCourse(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Post('courses/:courseId/subjects')
  createCourseSubject(
    @Req() request: AuthenticatedRequest,
    @Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @Body() body: unknown,
  ) {
    return this.admin.createCourseSubject(
      request.user,
      courseId,
      body,
      auditContext(request),
    );
  }

  @Patch('courses/:courseId/subjects/reorder')
  reorderCourseSubjects(
    @Req() request: AuthenticatedRequest,
    @Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @Body() body: unknown,
  ) {
    return this.admin.reorderCourseSubjects(
      request.user,
      courseId,
      body,
      auditContext(request),
    );
  }

  @Patch('course-subjects/:id')
  updateCourseSubject(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateCourseSubject(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Delete('course-subjects/:id')
  deleteCourseSubject(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.admin.deleteCourseSubject(
      request.user,
      id,
      auditContext(request),
    );
  }

  @Patch('subjects/:id')
  updateGlobalSubject(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateGlobalSubject(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Post('course-subjects/:courseSubjectId/chapters')
  createChapter(
    @Req() request: AuthenticatedRequest,
    @Param('courseSubjectId', new ParseUUIDPipe({ version: '4' }))
    courseSubjectId: string,
    @Body() body: unknown,
  ) {
    return this.admin.createChapter(
      request.user,
      courseSubjectId,
      body,
      auditContext(request),
    );
  }

  @Patch('course-subjects/:courseSubjectId/chapters/reorder')
  reorderChapters(
    @Req() request: AuthenticatedRequest,
    @Param('courseSubjectId', new ParseUUIDPipe({ version: '4' }))
    courseSubjectId: string,
    @Body() body: unknown,
  ) {
    return this.admin.reorderChapters(
      request.user,
      courseSubjectId,
      body,
      auditContext(request),
    );
  }

  @Patch('chapters/:id')
  updateChapter(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateChapter(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Delete('chapters/:id')
  deleteChapter(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.admin.deleteChapter(
      request.user,
      id,
      auditContext(request),
    );
  }

  @Get('chapters/:chapterId/topics')
  listChapterTopics(
    @Param('chapterId', new ParseUUIDPipe({ version: '4' })) chapterId: string,
  ) {
    return this.admin.listChapterTopics(chapterId);
  }

  @Post('chapters/:chapterId/topics')
  createTopic(
    @Req() request: AuthenticatedRequest,
    @Param('chapterId', new ParseUUIDPipe({ version: '4' })) chapterId: string,
    @Body() body: unknown,
  ) {
    return this.admin.createTopic(
      request.user,
      chapterId,
      body,
      auditContext(request),
    );
  }

  @Patch('chapters/:chapterId/topics/reorder')
  reorderTopics(
    @Req() request: AuthenticatedRequest,
    @Param('chapterId', new ParseUUIDPipe({ version: '4' })) chapterId: string,
    @Body() body: unknown,
  ) {
    return this.admin.reorderTopics(
      request.user,
      chapterId,
      body,
      auditContext(request),
    );
  }

  @Patch('topics/:id')
  updateTopic(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateTopic(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Delete('topics/:id')
  deleteTopic(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.admin.deleteTopic(
      request.user,
      id,
      auditContext(request),
    );
  }

  @Get('results')
  results(@Query('page') page?: string, @Query('limit') limit?: string) {
    const pagination =
      page !== undefined || limit !== undefined
        ? parsePaginationQuery(page, limit, 50, 100)
        : undefined;
    return this.admin.getResultsOverview(pagination);
  }

  @Get('settings')
  getSettings() {
    return this.admin.getSystemSettings();
  }

  @Patch('settings')
  @Roles('SUPERADMIN')
  updateSettings(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.admin.updateSystemSettings(
      request.user,
      body,
      auditContext(request),
    );
  }

  @Get('roles')
  listRoles() {
    return this.admin.listRoles();
  }

  @Post('roles')
  @Roles('SUPERADMIN')
  createRole(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.admin.createRole(request.user, body, auditContext(request));
  }

  @Patch('roles/:id')
  @Roles('SUPERADMIN')
  updateRole(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.admin.updateRole(
      request.user,
      id,
      body,
      auditContext(request),
    );
  }

  @Delete('roles/:id')
  @Roles('SUPERADMIN')
  deleteRole(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.admin.deleteRole(request.user, id, auditContext(request));
  }
}
