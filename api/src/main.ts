import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { createCorsOptions } from './cors.js';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance() as { set?: (key: string, val: unknown) => void };
  if (typeof instance?.set === 'function') {
    instance.set('trust proxy', 1);
  }
  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ extended: true, limit: '5mb' }));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableCors(createCorsOptions());
  app.enableShutdownHooks();

  const server = app.getHttpServer();
  if (server && typeof server.setTimeout === 'function') {
    server.requestTimeout = 30_000;
    server.headersTimeout = 35_000;
  }

  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT environment variable: ${process.env.PORT}`);
  }

  await app.listen(port, '0.0.0.0');
  logger.log(`API listening on 0.0.0.0:${port}`);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to start API server: ${message}`);
  process.exit(1);
});
