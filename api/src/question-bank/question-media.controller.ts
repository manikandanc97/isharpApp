import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard.js';
import { QuestionMediaAccessService } from './question-media-access.service.js';
import {
  deletePrivateQuestionMedia,
  deletePrivateQuestionMediaBatch,
  fetchPrivateQuestionMedia,
} from './question-media.helper.js';

@Controller('api')
export class QuestionMediaController {
  constructor(
    private readonly mediaAccess: QuestionMediaAccessService,
    private readonly config: ConfigService,
  ) {}

  @Get('media/question-media')
  @UseGuards(RateLimitGuard)
  @RateLimit(240, 60_000)
  async getPrivateQuestionMedia(
    @Req() request: Request,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ) {
    const mediaPath = await this.mediaAccess.authorizeMediaRequest(
      request,
      query,
    );
    const { buffer, contentType } = await fetchPrivateQuestionMedia(
      this.config,
      mediaPath,
    );

    response.setHeader('Content-Type', contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store, max-age=0');
    response.setHeader('Content-Security-Policy', "default-src 'none'");
    response.setHeader('Content-Length', String(buffer.length));
    response.status(HttpStatus.OK).send(buffer);
  }

  @Delete('admin/question-media')
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('ADMIN', 'SUPERADMIN', 'QUESTION_MANAGER')
  @RateLimit(60, 60_000)
  @HttpCode(HttpStatus.OK)
  async deleteQuestionMedia(@Query('path') mediaPath?: string) {
    const trimmed = mediaPath?.trim() ?? '';
    await this.mediaAccess.assertMediaNotReferenced(trimmed);
    await deletePrivateQuestionMedia(this.config, trimmed);
    return { deleted: true, path: trimmed };
  }

  @Post('admin/question-media/bulk-delete')
  @UseGuards(AuthGuard, RolesGuard, RateLimitGuard)
  @Roles('ADMIN', 'SUPERADMIN', 'QUESTION_MANAGER')
  @RateLimit(30, 60_000)
  @HttpCode(HttpStatus.OK)
  async bulkDeleteQuestionMedia(@Body() body: { paths?: unknown }) {
    if (!body || !Array.isArray(body.paths)) {
      throw new BadRequestException('paths array is required.');
    }
    const rawPaths = body.paths.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    );
    const uniquePaths = Array.from(new Set(rawPaths.map((p) => p.trim())));
    if (uniquePaths.length === 0) {
      return { deleted: [], skippedReferenced: [], failed: [] };
    }
    if (uniquePaths.length > 100) {
      throw new BadRequestException(
        'Cannot delete more than 100 media paths in a single request.',
      );
    }

    const { unreferenced, referenced } =
      await this.mediaAccess.filterUnreferencedMediaPaths(uniquePaths);
    const { deleted, failed } = await deletePrivateQuestionMediaBatch(
      this.config,
      unreferenced,
    );
    return {
      deleted,
      skippedReferenced: referenced,
      failed,
    };
  }
}
