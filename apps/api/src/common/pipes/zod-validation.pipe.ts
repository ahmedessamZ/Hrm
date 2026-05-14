import { Injectable, PipeTransform, UnprocessableEntityException } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import { ZodIssue, ZodSchema } from 'zod';

/**
 * Validates request bodies/queries/params against a Zod schema and translates
 * each issue's message via the active I18nContext.
 *
 * **Schema-side i18n (preferred path):**
 *   `z.string().email({ message: 'i18n:validation.invalid_email' })`
 *   The pipe detects the `i18n:` prefix, strips it, and resolves with `i18n.t(...)`.
 *
 * **Auto-mapping fallback:** for issues whose `message` is NOT prefixed, the pipe
 * looks at the Zod issue code and falls back to a sensible translation key.
 *
 * **Final fallback:** the literal English message Zod produced. This means schemas
 * that haven't been migrated to i18n keys still work — just untranslated.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}

  transform(value: unknown): unknown {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const errors: Record<string, string[]> = {};

    for (const issue of result.error.errors) {
      const field = issue.path.length > 0 ? issue.path.join('.') : 'root';
      if (!errors[field]) errors[field] = [];
      errors[field].push(this.translate(issue));
    }

    throw new UnprocessableEntityException({
      messageKey: 'validation.failed',
      errors,
    });
  }

  private translate(issue: ZodIssue): string {
    const i18n = I18nContext.current();
    const t = (key: string, args?: Record<string, unknown>): string => {
      if (!i18n) return key;
      try {
        return i18n.t(key, { args }) as string;
      } catch {
        return key;
      }
    };

    // Schema-side opt-in: `{ message: 'i18n:auth.invalid_credentials' }`.
    if (issue.message?.startsWith('i18n:')) {
      const key = issue.message.slice(5);
      return t(key);
    }

    // Auto-map common Zod codes to translation keys with field/args context.
    const field = issue.path.length > 0 ? String(issue.path[issue.path.length - 1]) : 'value';

    switch (issue.code) {
      case 'invalid_type':
        if (issue.received === 'undefined') return t('validation.required', { field });
        return t('validation.invalid_type', { field, expected: issue.expected });

      case 'invalid_string':
        if ('validation' in issue && issue.validation === 'email') {
          return t('validation.invalid_email');
        }
        if ('validation' in issue && issue.validation === 'uuid') {
          return t('validation.invalid_uuid');
        }
        return t('validation.invalid', { field });

      case 'invalid_date':
        return t('validation.invalid_date');

      case 'too_small': {
        const min = (issue as ZodIssue & { minimum?: number }).minimum ?? 0;
        if (issue.type === 'string') return t('validation.too_short', { field, min });
        return t('validation.min_value', { field, min });
      }

      case 'too_big': {
        const max = (issue as ZodIssue & { maximum?: number }).maximum ?? 0;
        if (issue.type === 'string') return t('validation.too_long', { field, max });
        return t('validation.max_value', { field, max });
      }

      case 'invalid_enum_value': {
        const opts = (issue as ZodIssue & { options?: unknown[] }).options ?? [];
        return t('validation.invalid_enum', { field, options: opts.join(', ') });
      }

      default:
        // Schema-supplied literal message (English fallback).
        return issue.message;
    }
  }
}
