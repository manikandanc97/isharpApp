import { randomUUID } from 'node:crypto';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

interface PrismaLikeError {
  code?: string;
  message?: string;
  cause?: { code?: string };
  meta?: { driverAdapterError?: { cause?: { kind?: string } } };
}

const DB_CONNECTIVITY_CODES = new Set([
  'P1001',
  'P1002',
  'P1017',
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ECONNRESET',
  '57P01',
  '57P02',
  '57P03',
]);

function getConnectivityErrorCode(exception: unknown): string | undefined {
  if (!exception || typeof exception !== 'object') return undefined;
  const err = exception as PrismaLikeError;
  if (err.code && DB_CONNECTIVITY_CODES.has(err.code)) return err.code;
  if (err.cause?.code && DB_CONNECTIVITY_CODES.has(err.cause.code)) {
    return err.cause.code;
  }
  const adapterKind = err.meta?.driverAdapterError?.cause?.kind;
  if (adapterKind === 'ConnectionClosed') return adapterKind;
  if (
    typeof err.message === 'string' &&
    (err.message.includes('Connection terminated unexpectedly') ||
      err.message.includes('Server has closed the connection'))
  ) {
    return 'CONNECTION_TERMINATED';
  }
  return undefined;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<{
      setHeader?: (name: string, value: string) => void;
      status: (code: number) => { json: (body: unknown) => void };
    }>();
    const request = ctx.getRequest<{
      method?: string;
      url?: string;
      headers?: Record<string, string | string[] | undefined>;
    }>();

    const rawReqId = request?.headers?.['x-request-id'];
    const requestId =
      typeof rawReqId === 'string' && rawReqId.trim()
        ? rawReqId.trim().slice(0, 64)
        : randomUUID();
    response.setHeader?.('x-request-id', requestId);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const resBody = exception.getResponse();
      const payload =
        typeof resBody === 'string'
          ? { statusCode: status, message: resBody }
          : resBody;
      response.status(status).json(payload);
      return;
    }

    const prismaErr = exception as PrismaLikeError | null;
    const code = prismaErr && typeof prismaErr === 'object' ? prismaErr.code : undefined;

    if (code === 'P2002') {
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        message: 'A record with this value already exists.',
      });
      return;
    }

    if (code === 'P2025') {
      response.status(HttpStatus.NOT_FOUND).json({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'The requested record was not found.',
      });
      return;
    }

    if (code === 'P2003' || code === 'P2023') {
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message:
          code === 'P2023'
            ? 'Invalid identifier format.'
            : 'Operation violates a related record constraint.',
      });
      return;
    }

    const connectivityCode = getConnectivityErrorCode(exception);
    if (connectivityCode) {
      this.logger.error(
        `[reqId=${requestId}] Database connectivity error (${connectivityCode}) on ${request?.method ?? 'UNKNOWN'} ${request?.url ?? ''}`,
      );
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Database service is temporarily unavailable.',
      });
      return;
    }

    const safeMessage =
      exception instanceof Error ? exception.message : 'Unknown error';
    this.logger.error(
      `[reqId=${requestId}] Unhandled exception on ${request?.method ?? 'UNKNOWN'} ${request?.url ?? ''}: ${safeMessage}`,
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'An unexpected server error occurred.',
    });
  }
}
