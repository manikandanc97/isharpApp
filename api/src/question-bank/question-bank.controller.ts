import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import {
  resolveClientIp,
  resolveRequestId,
} from '../audit-logs/audit-log.sanitizer.js';
import { AuditLogService } from '../audit-logs/audit-log.service.js';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit-logs/audit-log.types.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard.js';
import {
  assertInt,
  optionalUuid,
  parsePaginationQuery,
} from '../common/utils/request-validation.util.js';
import { QuestionBankService } from './question-bank.service.js';

@Controller('api/admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN', 'QUESTION_MANAGER')
export class QuestionBankController {
  constructor(
    private readonly bank: QuestionBankService,
    private readonly auditLogService: AuditLogService,
  ) {}

  private context(req: AuthenticatedRequest) {
    return {
      ipAddress: resolveClientIp(req),
      requestId: resolveRequestId(req),
    };
  }
  @Get('questions')
  questions(
    @Query('query') query?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('subject') subject?: string,
    @Query('difficulty') difficulty?: string,
    @Query('chapterId') chapterId?: string,
    @Query('type') type?: string,
    @Query('language') language?: string,
  ) {
    const filter = {
      query,
      subjectCode: subject,
      difficulty,
      chapterId: optionalUuid(chapterId, 'chapterId'),
      type,
      language,
    };
    if (page !== undefined || limit !== undefined) {
      const pagination = parsePaginationQuery(page, limit, 50, 250);
      return this.bank.listQuestionsPaginated({
        ...filter,
        page: pagination.page,
        limit: pagination.limit,
      });
    }
    return this.bank.listQuestions(filter);
  }
  @Post('questions')
  async createQuestion(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const isUpdate = Boolean(
      body &&
        typeof body === 'object' &&
        !Array.isArray(body) &&
        typeof (body as Record<string, unknown>).id === 'string' &&
        (body as Record<string, unknown>).id,
    );
    const saved = await this.bank.saveQuestion(req.user.profileId, body);
    const savedObj = saved as { id?: string; externalId?: string | null; difficulty?: string };
    await this.auditLogService.record({
      actor: req.user,
      action: isUpdate ? AUDIT_ACTIONS.UPDATE : AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.QUESTION_BANK,
      targetEntityType: 'Question',
      targetEntityId: savedObj?.id ?? null,
      targetEntityName: savedObj?.externalId || savedObj?.id || null,
      details: `${isUpdate ? 'Updated' : 'Created'} question ${savedObj?.externalId || savedObj?.id || ''}.`.trim(),
      newValues: savedObj?.difficulty ? { difficulty: savedObj.difficulty } : null,
      context: this.context(req),
    });
    return saved;
  }
  @Post('questions/import')
  async importQuestions(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const result = (await this.bank.importQuestions(req.user.profileId, body)) as {
      total?: number;
      importedCount?: number;
      skippedCount?: number;
      failedCount?: number;
    };
    const total = result?.total ?? 0;
    const created = result?.importedCount ?? 0;
    const skipped = result?.skippedCount ?? 0;
    const failed = result?.failedCount ?? 0;
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.BULK_IMPORT,
      module: AUDIT_MODULES.QUESTION_BANK,
      targetEntityType: 'QuestionImport',
      details: `Imported ${created} question(s) into Question Bank (total: ${total}, skipped: ${skipped}, failed: ${failed}).`,
      metadata: { total, created, skipped, failed },
      context: this.context(req),
    });
    return result;
  }
  @Post('questions/import/preflight')
  @UseGuards(RateLimitGuard)
  @RateLimit(15, 60_000)
  importPreflight(@Body() body: unknown) {
    return this.bank.importPreflight(body);
  }
  @Post('questions/backfill-fingerprints')
  backfillFingerprints(@Query('batchSize') batchSize?: string) {
    const size =
      batchSize !== undefined && batchSize !== ''
        ? assertInt(Number(batchSize), 'batchSize', 1, 500)
        : 100;
    return this.bank.backfillFingerprints(size);
  }
  @Delete('questions/:id')
  deleteQuestion(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.bank.deleteQuestion(id, req.user, this.context(req));
  }
  @Get('mock-tests') mockTests() {
    return this.bank.listMockTests();
  }
  @Post('mock-tests')
  async createMockTest(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const created = (await this.bank.createMockTest(req.user.profileId, body)) as {
      id?: string;
      title?: string;
    };
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.CREATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'MockTest',
      targetEntityId: created?.id ?? null,
      targetEntityName: created?.title ?? null,
      details: `Created mock test ${created?.title || created?.id || ''}.`.trim(),
      context: this.context(req),
    });
    return created;
  }
  @Post('mock-tests/:id/questions')
  async setQuestions(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
  ) {
    const result = await this.bank.setMockTestQuestions(id, body);
    await this.auditLogService.record({
      actor: req.user,
      action: AUDIT_ACTIONS.UPDATE,
      module: AUDIT_MODULES.TEST_SERIES,
      targetEntityType: 'MockTest',
      targetEntityId: id,
      details: `Updated questions assigned to mock test ${id}.`,
      context: this.context(req),
    });
    return result;
  }
  @Post('question-media')
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 60_000)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  upload(
    @UploadedFile()
    file?: {
      buffer: Buffer;
      mimetype: string;
      originalname: string;
      size: number;
    },
  ) {
    return this.bank.uploadImage(file);
  }
}
