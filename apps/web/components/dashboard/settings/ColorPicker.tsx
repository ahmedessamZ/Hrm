'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useController, useFormContext } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { SettingsFormValues } from './SettingsForm.schemas';

type ColorPresetKey =
  | 'blue'
  | 'green'
  | 'violet'
  | 'amber'
  | 'red'
  | 'pink'
  | 'cyan'
  | 'indigo';

const COLOR_PRESETS: ReadonlyArray<{ hex: string; nameKey: ColorPresetKey }> = [
  { hex: '#3B82F6', nameKey: 'blue' },
  { hex: '#10B981', nameKey: 'green' },
  { hex: '#8B5CF6', nameKey: 'violet' },
  { hex: '#F59E0B', nameKey: 'amber' },
  { hex: '#EF4444', nameKey: 'red' },
  { hex: '#EC4899', nameKey: 'pink' },
  { hex: '#06B6D4', nameKey: 'cyan' },
  { hex: '#6366F1', nameKey: 'indigo' },
];

const HEX_PREVIEW_RE = /^#[0-9A-Fa-f]{6}$/;

interface Props {
  disabled?: boolean;
}

export function ColorPicker({ disabled }: Props) {
  const t = useTranslations('settings.branding');
  const { control } = useFormContext<SettingsFormValues>();
  const {
    field,
    fieldState: { error },
  } = useController({ name: 'primary_color', control });

  const errorMsg = error?.message;
  const errorText = typeof errorMsg === 'string' && errorMsg.startsWith('i18n:')
    ? t(errorMsg.slice('i18n:settings.branding.'.length))
    : errorMsg;

  const value = field.value ?? '';
  const isValidPreview = HEX_PREVIEW_RE.test(value);

  return (
    <div className="space-y-3">
      <Label>{t('primaryColor')}</Label>

      {/* Presets */}
      <div>
        <p className="text-muted-foreground mb-2 text-xs">{t('presets')}</p>
        <div className="flex flex-wrap gap-2">
          {COLOR_PRESETS.map(({ hex, nameKey }) => {
            const selected = value.toUpperCase() === hex;
            return (
              <button
                key={hex}
                type="button"
                disabled={disabled}
                aria-label={t(`presetNames.${nameKey}`)}
                aria-pressed={selected}
                onClick={() => field.onChange(hex)}
                className={cn(
                  'relative h-9 w-9 rounded-md border-2 transition-transform',
                  'hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50',
                  selected ? 'border-foreground' : 'border-transparent'
                )}
                style={{ backgroundColor: hex }}
              >
                {selected && (
                  <Check
                    className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom hex + preview */}
      <div className="flex items-end gap-3">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="primary_color_hex" className="text-xs font-normal">
            {t('customHex')}
          </Label>
          <Input
            id="primary_color_hex"
            disabled={disabled}
            value={value}
            onChange={(e) => field.onChange(e.target.value)}
            onBlur={field.onBlur}
            placeholder="#RRGGBB"
            className="font-mono uppercase"
            aria-invalid={errorText ? true : undefined}
          />
        </div>
        <div className="space-y-1.5">
          <p className="text-muted-foreground text-xs">{t('preview')}</p>
          <div
            className="h-10 w-16 rounded-md border border-border"
            style={{
              backgroundColor: isValidPreview ? value : 'transparent',
              backgroundImage: isValidPreview
                ? undefined
                : 'repeating-conic-gradient(#eee 0% 25%, #fff 0% 50%) 0 0 / 16px 16px',
            }}
            aria-hidden="true"
          />
        </div>
      </div>

      {errorText && (
        <p className="text-destructive text-sm" role="alert">
          {errorText}
        </p>
      )}
    </div>
  );
}
