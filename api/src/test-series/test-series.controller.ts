import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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
import {
  assertUuid,
  optionalUuid,
  parsePaginationQuery,
} from '../common/utils/request-validation.util.js';
import {
  parseCreateAssessmentTestDto,
  parseCreateCategoryDto,
  parseCreateStandaloneTestDto,
  parseCreateTestSeriesDto,
  parseDuplicateTestDto,
  parseGenerateQuestionsDto,
  parseSetTestBlueprintDto,
  parseSetTestQuestionsDto,
  parseUpdateAssessmentTestDto,
  parseUpdateCategoryDto,
  parseUpdateStandaloneTestDto,
  parseUpdateTestSeriesDto,
} from './dto/test-series.validators.js';
import { QuestionSelectionEngine } from './question-selection.engine.js';
import { TestSeriesService } from './test-series.service.js';

@Controller('api/admin/test-series')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class TestSeriesController {
  constructor(
    private readonly service: TestSeriesService,
    private readonly questionEngine: QuestionSelectionEngine,
    private readonly auditLogService: AuditLogService,
  ) {}

  private context(req: AuthenticatedRequest) {
    return {
      ipAddress: resolveClientIp(req),
      requestId: resolveRequestId(req),
    };
  }

  // --------------------------------------------------------------------------
  // CATEGORIES
  // --------------------------------------------------------------------------

  @Get('categories')
  getCategories() {
    return this.service.getCategories();
  }

  @Post('categories')
  async createCategory(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const dto = parseCreateCategoryDto(body);
    const created = (await this.service.createCategory(dto)) as {
      id?: string;
      name?: string;
    };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'TestCategory',
      targetEntityId: created?.id ?? null,
      targetEntityName: created?.name ?? dto.name,
      details: `Created test category ${created?.name ?? dto.name}.`,
      context: this.context(req),
    });
    return created;
  }

  @Patch('categories/:id')
  async updateCategory(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    const dto = parseUpdateCategoryDto(body);
    const updated = (await this.service.updateCategory(id, dto)) as {
      name?: string;
    };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'TestCategory',
      targetEntityId: id,
      targetEntityName: updated?.name ?? null,
      details: `Updated test category ${updated?.name || id}.`,
      context: this.context(req),
    });
    return updated;
  }

  @Delete('categories/:id')
  async deleteCategory(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('moveToCategoryId') moveToCategoryId?: string,
  ) {
    const res = await this.service.deleteCategory(
      id,
      optionalUuid(moveToCategoryId, 'moveToCategoryId'),
    );
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.DELETE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'TestCategory',
      targetEntityId: id,
      details: `Deleted test category ${id}.`,
      context: this.context(req),
    });
    return res;
  }

  // --------------------------------------------------------------------------
  // EXAM PATTERN CONFIGURATION & QUESTION ENGINE
  // --------------------------------------------------------------------------

  @Get('config/exam-pattern')
  getExamConfiguration() {
    return this.service.getExamConfiguration();
  }

  @Post('questions/generate')
  generateQuestions(@Body() body: unknown) {
    const dto = parseGenerateQuestionsDto(body);
    return this.questionEngine.generateQuestions({
      subjectAllocations: dto.subjectAllocations,
      excludeQuestionIds: dto.excludeQuestionIds,
    });
  }

  @Get('questions/search')
  searchQuestions(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('subjectCode') subjectCode?: string,
    @Query('courseSubjectId') courseSubjectId?: string,
    @Query('chapterId') chapterId?: string,
    @Query('difficulty') difficulty?: string,
    @Query('type') type?: string,
    @Query('query') query?: string,
    @Query('excludeIds') excludeIds?: string,
  ) {
    const pagination = parsePaginationQuery(page, limit, 20, 50);
    return this.questionEngine.searchEligibleQuestions({
      page: pagination.page,
      limit: pagination.limit,
      subjectCode,
      courseSubjectId:
        courseSubjectId && courseSubjectId !== 'ALL'
          ? optionalUuid(courseSubjectId, 'courseSubjectId')
          : courseSubjectId,
      chapterId:
        chapterId && chapterId !== 'ALL'
          ? optionalUuid(chapterId, 'chapterId')
          : chapterId,
      difficulty,
      type,
      query,
      excludeIds: excludeIds ? excludeIds.split(',').filter(Boolean) : undefined,
    });
  }

  // --------------------------------------------------------------------------
  // CATEGORY-BASED TESTS (PRIMARY WORKSPACE ENDPOINTS)
  // --------------------------------------------------------------------------

  @Get('tests')
  listTests(
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('subjectCode') subjectCode?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePaginationQuery(page, limit, 20, 100);
    return this.service.listTests({
      categoryId:
        categoryId && categoryId !== 'ALL'
          ? optionalUuid(categoryId, 'categoryId')
          : categoryId,
      search,
      subjectCode,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Post('tests')
  async createStandaloneTest(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const dto = parseCreateStandaloneTestDto(body);
    const created = (await this.service.createStandaloneTest(
      req.user.profileId,
      dto,
    )) as { id?: string; title?: string };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'AssessmentTest',
      targetEntityId: created?.id ?? null,
      targetEntityName: created?.title ?? dto.title,
      details: `Created test ${created?.title ?? dto.title}.`,
      newValues: {
        title: dto.title,
        durationMinutes: dto.durationMinutes,
        totalQuestions: dto.totalQuestions,
      },
      context: this.context(req),
    });
    return created;
  }

  @Get('tests/:testId')
  getStandaloneTest(
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    return this.service.getTestById(testId);
  }

  @Patch('tests/:testId')
  async updateStandaloneTest(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    const dto = parseUpdateStandaloneTestDto(body);
    const updated = (await this.service.updateStandaloneTest(testId, dto)) as {
      title?: string;
    };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'AssessmentTest',
      targetEntityId: testId,
      targetEntityName: updated?.title ?? null,
      details: `Updated test ${updated?.title || testId}.`,
      newValues: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.durationMinutes !== undefined
          ? { durationMinutes: dto.durationMinutes }
          : {}),
        ...(dto.totalQuestions !== undefined
          ? { totalQuestions: dto.totalQuestions }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      context: this.context(req),
    });
    return updated;
  }

  @Delete('tests/:testId')
  async deleteStandaloneTest(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    const res = await this.service.deleteStandaloneTest(testId);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.DELETE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'AssessmentTest',
      targetEntityId: testId,
      details: `Deleted test ${testId}.`,
      context: this.context(req),
    });
    return res;
  }

  @Post('tests/:testId/duplicate')
  async duplicateStandaloneTest(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body?: unknown,
  ) {
    const created = (await this.service.duplicateStandaloneTest(
      req.user.profileId,
      testId,
      parseDuplicateTestDto(body),
    )) as { id?: string; title?: string };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'AssessmentTest',
      targetEntityId: created?.id ?? null,
      targetEntityName: created?.title ?? null,
      details: `Duplicated test ${testId} as ${created?.title || created?.id || 'new test'}.`,
      context: this.context(req),
    });
    return created;
  }

  @Put('tests/:testId/questions')
  async setStandaloneTestQuestions(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    const dto = parseSetTestQuestionsDto(body);
    const res = await this.service.setTestQuestions(testId, dto);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'AssessmentTest',
      targetEntityId: testId,
      details: `Updated question assignments for test ${testId} (${dto.questions.length} question(s)).`,
      metadata: { questionCount: dto.questions.length },
      context: this.context(req),
    });
    return res;
  }

  // --------------------------------------------------------------------------
  // LEGACY TEST SERIES ROUTES (KEPT FOR BACKWARD COMPATIBILITY)
  // --------------------------------------------------------------------------

  @Get()
  listSeries(
    @Query('categoryId') categoryId?: string,
    @Query('isActive') isActive?: string,
    @Query('academicYear') academicYear?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listSeries({
      categoryId,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      academicYear,
      search,
    });
  }

  @Get(':id')
  getSeriesById(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.getSeriesById(id);
  }

  @Post()
  async createSeries(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const dto = parseCreateTestSeriesDto(body);
    const created = (await this.service.createSeries(
      req.user.profileId,
      dto,
    )) as { id?: string; title?: string };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'TestSeries',
      targetEntityId: created?.id ?? null,
      targetEntityName: created?.title ?? dto.title,
      details: `Created test series ${created?.title ?? dto.title}.`,
      context: this.context(req),
    });
    return created;
  }

  @Patch(':id')
  async updateSeries(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    const updated = (await this.service.updateSeries(
      id,
      parseUpdateTestSeriesDto(body),
    )) as { title?: string };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'TestSeries',
      targetEntityId: id,
      targetEntityName: updated?.title ?? null,
      details: `Updated test series ${updated?.title || id}.`,
      context: this.context(req),
    });
    return updated;
  }

  @Delete(':id')
  async deleteSeries(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    const res = await this.service.deleteSeries(id);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.DELETE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'TestSeries',
      targetEntityId: id,
      details: `Deleted test series ${id}.`,
      context: this.context(req),
    });
    return res;
  }

  @Post(':id/duplicate')
  duplicateSeries(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.service.duplicateSeries(req.user.profileId, id);
  }

  @Post(':id/tests')
  createTest(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.service.createTest(
      req.user.profileId,
      id,
      parseCreateAssessmentTestDto(body),
    );
  }

  @Get(':id/tests/:testId')
  getTestById(
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    return this.service.getTestById(testId);
  }

  @Patch(':id/tests/:testId')
  updateTest(
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    return this.service.updateTest(testId, parseUpdateAssessmentTestDto(body));
  }

  @Delete(':id/tests/:testId')
  deleteTest(
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    return this.service.deleteTest(testId);
  }

  @Post(':id/tests/:testId/duplicate')
  duplicateTest(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body?: unknown,
  ) {
    return this.service.duplicateTest(
      req.user.profileId,
      testId,
      parseDuplicateTestDto(body),
    );
  }

  @Post(':id/tests-reorder')
  reorderTests(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body('orderedTestIds') orderedTestIds: unknown,
  ) {
    if (!Array.isArray(orderedTestIds) || orderedTestIds.length > 200) {
      throw new BadRequestException(
        'orderedTestIds must be an array of at most 200 UUIDs',
      );
    }
    const ids = orderedTestIds.map((item, i) =>
      assertUuid(item, `orderedTestIds[${i}]`),
    );
    return this.service.reorderTests(id, ids);
  }

  @Put(':id/tests/:testId/questions')
  setTestQuestions(
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    return this.service.setTestQuestions(testId, parseSetTestQuestionsDto(body));
  }

  @Put(':id/tests/:testId/blueprint')
  async setTestBlueprint(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    const res = await this.service.setTestBlueprint(
      testId,
      parseSetTestBlueprintDto(body),
    );
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CONFIGURATION_CHANGE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'AssessmentTestBlueprint',
      targetEntityId: testId,
      details: `Updated blueprint configuration for test ${testId}.`,
      context: this.context(req),
    });
    return res;
  }
}
