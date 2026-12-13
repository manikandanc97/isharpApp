import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import compression from 'compression';
import { json, urlencoded, type Request, type Response } from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { SanitizeBodyPipe } from './common/pipes/sanitize-body.pipe.js';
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
  app.use(
    compression({
      threshold: 1024,
      filter: (req: Request, res: Response) => {
        if (req.headers['x-no-compression']) {
          return false;
        }
        // Avoid compressing sensitive auth/session payloads (BREACH mitigation)
        if (
          req.path.startsWith('/api/auth') ||
          req.path.startsWith('/api/session')
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );
  app.use((_req: unknown, res: { setHeader: (name: string, value: string) => void; removeHeader?: (name: string) => void }, next: () => void) => {
    res.removeHeader?.('X-Powered-By');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains',
      );
    }
    next();
  });
  app.useGlobalPipes(new SanitizeBodyPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableCors(createCorsOptions());
  app.enableShutdownHooks();

  const server = app.getHttpServer();
  if (server && typeof server.setTimeout === 'function') {
    server.requestTimeout = 30_000;
    server.headersTimeout = 35_000;
  }

  const port = Number(process.env.PORT || 4001);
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
