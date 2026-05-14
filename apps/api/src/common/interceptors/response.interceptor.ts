import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { I18nContext } from 'nestjs-i18n';
import type { ApiResponse, PaginationMeta } from '../interfaces/api-response.interface';

/**
 * Wraps every non-error response into the canonical envelope:
 *   { status, message, data, meta?, warning? }
 *
 * Controllers may return:
 *   - `{ messageKey: 'auth.login_successful', messageArgs?: {...}, data, meta? }`  (i18n path — preferred)
 *   - `{ message: 'literal text', data, meta? }`                                    (legacy path — back-compat)
 *   - any plain value (wrapped under `data`, message defaults to common.operation_successful)
 *
 * The locale comes from nestjs-i18n's resolvers (?lang= → x-lang → Accept-Language → fallback `en`).
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(ctx: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    const i18n = I18nContext.current(ctx);
    const translate = (key: string, args?: Record<string, unknown>): string => {
      if (!i18n) return key;
      try {
        return i18n.t(key, { args }) as string;
      } catch {
        return key;
      }
    };

    return next.handle().pipe(
      map((data) => {
        if (data === null || data === undefined) {
          return {
            status: true,
            message: translate('common.operation_successful'),
            data: null,
          };
        }

        const isPlainObject =
          typeof data === 'object' && !Array.isArray(data) && data !== null;

        let message = translate('common.operation_successful');
        let responseData: unknown = data;
        let meta: PaginationMeta | undefined;
        let warning: string | undefined;

        if (isPlainObject) {
          const obj = data as Record<string, unknown>;

          // i18n-path: messageKey + optional messageArgs.
          if (typeof obj['messageKey'] === 'string') {
            const key = obj['messageKey'];
            const args = (obj['messageArgs'] as Record<string, unknown> | undefined) ?? undefined;
            message = translate(key, args);
            const {
              messageKey: _k,
              messageArgs: _a,
              meta: m,
              data: d,
              warning: w,
              ...rest
            } = obj;
            responseData = d !== undefined ? d : (Object.keys(rest).length > 0 ? rest : null);
            if (m) meta = m as PaginationMeta;
            if (typeof w === 'string') warning = w;
          }
          // Legacy back-compat: literal `message` string still works.
          else if (typeof obj['message'] === 'string') {
            message = obj['message'];
            const { message: _, meta: m, data: d, warning: w, ...rest } = obj;
            responseData = d !== undefined ? d : (Object.keys(rest).length > 0 ? rest : null);
            if (m) meta = m as PaginationMeta;
            if (typeof w === 'string') warning = w;
          } else if ('meta' in obj) {
            const { meta: m, ...rest } = obj;
            responseData = rest;
            meta = m as PaginationMeta;
          }
        }

        const response: ApiResponse<unknown> = {
          status: true,
          message,
          data: responseData as T,
        };

        if (meta) response.meta = meta;
        if (warning) response.warning = warning;

        return response as ApiResponse<T>;
      }),
    );
  }
}
