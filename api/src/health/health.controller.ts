import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HealthService } from './health.service.js';

type HealthResponse = {
  status: 'ok';
  api: 'up';
  database: 'up';
};

type LivenessResponse = {
  status: 'ok';
  api: 'up';
};

@Controller('api/health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  live(): LivenessResponse {
    return {
      status: 'ok',
      api: 'up',
    };
  }

  @Get()
  async check(): Promise<HealthResponse> {
    try {
      await this.healthService.checkDatabase();

      return {
        status: 'ok',
        api: 'up',
        database: 'up',
      };
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : 'UNKNOWN';
      const message =
        error instanceof Error ? error.message : 'Database health check failed';
      this.logger.error(`Database health check failed (${code}): ${message}`);
      throw new ServiceUnavailableException({
        status: 'error',
        api: 'up',
        database: 'down',
      });
    }
  }
}
