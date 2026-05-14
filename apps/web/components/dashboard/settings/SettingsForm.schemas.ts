import { z } from 'zod';
import type { SettingsResource } from '@hrm/types';

const HEX = /^#[0-9A-F]{6}$/i;

export const SettingsFormSchema = z.object({
  company_name: z
    .string()
    .trim()
    .min(1, { message: 'i18n:settings.companyInfo.errors.required' })
    .max(120, { message: 'i18n:settings.companyInfo.errors.tooLong' }),

  primary_color: z
    .string()
    .trim()
    .transform((v) => (v.startsWith('#') ? v : `#${v}`).toUpperCase())
    .pipe(
      z.string().regex(HEX, { message: 'i18n:settings.branding.errors.invalidHex' })
    ),

  timezone: z.string().refine(
    (v) => {
      if (typeof Intl === 'undefined' || typeof Intl.supportedValuesOf !== 'function') {
        return v.length > 0;
      }
      return Intl.supportedValuesOf('timeZone').includes(v);
    },
    { message: 'i18n:settings.regional.errors.invalidTimezone' }
  ),

  first_day_of_week: z.enum(['sunday', 'monday', 'saturday']),

  date_format: z.enum(['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD-MM-YYYY']),
});

export type SettingsFormValues = z.infer<typeof SettingsFormSchema>;

export function toFormValues(s: SettingsResource): SettingsFormValues {
  return {
    company_name: s.company_name,
    primary_color: s.primary_color,
    timezone: s.timezone,
    first_day_of_week: s.first_day_of_week,
    date_format: s.date_format,
  };
}

export const FIRST_DAY_OPTIONS = ['sunday', 'monday', 'saturday'] as const;
export const DATE_FORMAT_OPTIONS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'DD-MM-YYYY',
] as const;
