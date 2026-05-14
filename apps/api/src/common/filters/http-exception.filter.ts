import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { I18nContext } from 'nestjs-i18n';
import type { ApiErrorResponse, ApiErrorValue } from '../interfaces/api-response.interface';

/**
 * Maps every error to the canonical envelope:
 *   { status: false, message, errors? }
 *
 * Services may throw `new <Http>Exception({ messageKey, messageArgs?, errors? })` for i18n-aware messages,
 * or pass a literal string `message` for back-compat. Both flow through the resolver below.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const i18n = I18nContext.current(host);
    const t = (key: string, args?: Record<string, unknown>): string => {
      if (!i18n) return key;
      try {
        return i18n.t(key, { args }) as string;
      } catch {
        return key;
      }
    };

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      let message = exception.message;
      let errors: Record<string, ApiErrorValue> | undefined;

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;

        // Preferred: i18n key.
        if (typeof resp['messageKey'] === 'string') {
          const key = resp['messageKey'];
          const args = (resp['messageArgs'] as Record<string, unknown> | undefined) ?? undefined;
          message = t(key, args);
        } else if (typeof resp['message'] === 'string') {
          message = resp['message'];
        } else if (Array.isArray(resp['message'])) {
          // class-validator style (fallback) — convert array to errors record
          message = t('validation.failed');
          errors = { root: resp['message'] as string[] };
        }

        if (resp['errors'] && typeof resp['errors'] === 'object') {
          errors = resp['errors'] as Record<string, ApiErrorValue>;
        }
      }

      const body: ApiErrorResponse = { status: false, message };
      if (errors) body.errors = errors;

      response.status(status).json(body);
    } else {
      // Unhandled / unknown error
      if (process.env['NODE_ENV'] !== 'production') {
        this.logger.error(exception);
      } else {
        this.logger.error('Unhandled exception');
      }

      response.status(500).json({ status: false, message: t('common.server_error') });
    }
  }
}
