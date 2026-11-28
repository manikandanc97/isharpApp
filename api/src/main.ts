import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { createCorsOptions } from './cors.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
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

  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
