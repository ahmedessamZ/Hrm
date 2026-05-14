import { z, type ZodErrorMap } from 'zod';

type Translator = (key: string, values?: Record<string, string | number>) => string;

export function buildZodErrorMap(t: Translator): ZodErrorMap {
  return (issue, ctx) => {
    switch (issue.code) {
      case z.ZodIssueCode.invalid_type:
        if (issue.received === 'undefined' || issue.received === 'null') {
          return { message: t('required') };
        }
        return { message: t('invalid_type') };

      case z.ZodIssueCode.invalid_string:
        if (issue.validation === 'email') return { message: t('invalid_email') };
        if (issue.validation === 'url') return { message: t('invalid_url') };
        if (issue.validation === 'uuid') return { message: t('invalid_uuid') };
        if (issue.validation === 'datetime') return { message: t('invalid_date') };
        return { message: t('invalid_type') };

      case z.ZodIssueCode.invalid_enum_value:
        return { message: t('invalid_enum') };

      case z.ZodIssueCode.invalid_date:
        return { message: t('invalid_date') };

      case z.ZodIssueCode.too_small: {
        const min = Number(issue.minimum);
        if (issue.type === 'array') {
          return { message: t('too_small_array', { min }) };
        }
        if (issue.type === 'string') {
          if (min === 1) return { message: t('too_short_one') };
          return { message: t('too_short', { min }) };
        }
        return { message: t('too_small_number', { min }) };
      }

      case z.ZodIssueCode.too_big: {
        const max = Number(issue.maximum);
        if (issue.type === 'array') {
          return { message: t('too_big_array', { max }) };
        }
        if (issue.type === 'string') {
          return { message: t('too_long', { max }) };
        }
        return { message: t('too_big_number', { max }) };
      }

      default:
        return { message: ctx.defaultError };
    }
  };
}
