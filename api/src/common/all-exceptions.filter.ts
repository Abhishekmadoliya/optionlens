import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { EngineError } from '../engine';

/** One JSON error shape for the whole API: { statusCode, message, errors? }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = { message: 'Internal server error' };

    if (exception instanceof EngineError) {
      statusCode = HttpStatus.UNPROCESSABLE_ENTITY;
      body = { message: exception.message, code: exception.code };
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const r = exception.getResponse();
      body = typeof r === 'string' ? { message: r } : { ...(r as object) };
      if (Array.isArray(body.message)) {
        body = { message: 'Validation failed', errors: body.message };
      }
    } else {
      this.log.error(exception instanceof Error ? exception.stack : String(exception));
    }
    res.status(statusCode).json({ statusCode, ...body });
  }
}
