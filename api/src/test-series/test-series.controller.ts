import {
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
  ) {}

  // --------------------------------------------------------------------------
  // CATEGORIES
  // --------------------------------------------------------------------------

  @Get('categories')
  getCategories() {
    return this.service.getCategories();
  }

  @Post('categories')
  createCategory(@Body() body: unknown) {
    return this.service.createCategory(parseCreateCategoryDto(body));
  }

  @Patch('categories/:id')
  updateCategory(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.service.updateCategory(id, parseUpdateCategoryDto(body));
  }

  @Delete('categories/:id')
  deleteCategory(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('moveToCategoryId') moveToCategoryId?: string,
  ) {
    return this.service.deleteCategory(
      id,
      optionalUuid(moveToCategoryId, 'moveToCategoryId'),
    );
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
  createStandaloneTest(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.service.createStandaloneTest(
      req.user.profileId,
      parseCreateStandaloneTestDto(body),
    );
  }

  @Get('tests/:testId')
  getStandaloneTest(
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    return this.service.getTestById(testId);
  }

  @Patch('tests/:testId')
  updateStandaloneTest(
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    return this.service.updateStandaloneTest(
      testId,
      parseUpdateStandaloneTestDto(body),
    );
  }

  @Delete('tests/:testId')
  deleteStandaloneTest(
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
  ) {
    return this.service.deleteStandaloneTest(testId);
  }

  @Post('tests/:testId/duplicate')
  duplicateStandaloneTest(
    @Req() req: AuthenticatedRequest,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body?: unknown,
  ) {
    return this.service.duplicateStandaloneTest(
      req.user.profileId,
      testId,
      parseDuplicateTestDto(body),
    );
  }

  @Put('tests/:testId/questions')
  setStandaloneTestQuestions(
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    return this.service.setTestQuestions(testId, parseSetTestQuestionsDto(body));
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
  createSeries(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return this.service.createSeries(
      req.user.profileId,
      parseCreateTestSeriesDto(body),
    );
  }

  @Patch(':id')
  updateSeries(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    return this.service.updateSeries(id, parseUpdateTestSeriesDto(body));
  }

  @Delete(':id')
  deleteSeries(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.deleteSeries(id);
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
    const ids = Array.isArray(orderedTestIds)
      ? orderedTestIds.map((item, i) => assertUuid(item, `orderedTestIds[${i}]`))
      : [];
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
  setTestBlueprint(
    @Param('id', new ParseUUIDPipe({ version: '4' })) _seriesId: string,
    @Param('testId', new ParseUUIDPipe({ version: '4' })) testId: string,
    @Body() body: unknown,
  ) {
    return this.service.setTestBlueprint(testId, parseSetTestBlueprintDto(body));
  }
}
