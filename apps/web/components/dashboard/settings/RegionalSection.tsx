'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Controller, useFormContext } from 'react-hook-form';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  DATE_FORMAT_OPTIONS,
  FIRST_DAY_OPTIONS,
  type SettingsFormValues,
} from './SettingsForm.schemas';

interface Props {
  disabled?: boolean;
}

function getTimezones(): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      // fall through
    }
  }
  return ['UTC', 'Africa/Cairo', 'Asia/Riyadh', 'Europe/London', 'America/New_York'];
}

export function RegionalSection({ disabled }: Props) {
  const t = useTranslations('settings.regional');
  const tCommon = useTranslations('common');
  const {
    control,
    formState: { errors },
  } = useFormContext<SettingsFormValues>();
  const [open, setOpen] = useState(false);

  const timezones = useMemo(() => getTimezones(), []);

  const tzError = errors.timezone?.message;
  const tzErrorText = typeof tzError === 'string' && tzError.startsWith('i18n:')
    ? t(tzError.slice('i18n:settings.regional.'.length))
    : tzError;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Timezone — searchable */}
        <div className="space-y-2">
          <Label htmlFor="timezone">{t('timezone')}</Label>
          <Controller
            name="timezone"
            control={control}
            render={({ field }) => (
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger
                  id="timezone"
                  role="combobox"
                  aria-expanded={open}
                  aria-invalid={tzErrorText ? true : undefined}
                  disabled={disabled}
                  className={cn(
                    buttonVariants({ variant: 'outline' }),
                    'w-full justify-between font-normal'
                  )}
                >
                  <span className="truncate text-start">
                    {field.value || (
                      <span className="text-muted-foreground">{t('selectTimezone')}</span>
                    )}
                  </span>
                  <ChevronsUpDown
                    className="text-muted-foreground ms-2 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </PopoverTrigger>
                <PopoverContent
                  className="p-0"
                  align="start"
                  style={{ width: 'var(--radix-popover-trigger-width)' }}
                >
                  <Command>
                    <CommandInput placeholder={tCommon('search')} />
                    <CommandList>
                      <CommandEmpty>{t('noTimezone')}</CommandEmpty>
                      <CommandGroup>
                        {timezones.map((tz) => (
                          <CommandItem
                            key={tz}
                            value={tz}
                            onSelect={() => {
                              field.onChange(tz);
                              setOpen(false);
                            }}
                            className="flex items-center gap-2"
                          >
                            <Check
                              className={cn(
                                'h-4 w-4',
                                field.value === tz ? 'opacity-100' : 'opacity-0'
                              )}
                              aria-hidden="true"
                            />
                            <span className="text-sm">{tz}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            )}
          />
          {tzErrorText && (
            <p className="text-destructive text-sm" role="alert">
              {tzErrorText}
            </p>
          )}
        </div>

        {/* First day of week */}
        <div className="space-y-2">
          <Label htmlFor="first_day_of_week">{t('firstDayOfWeek')}</Label>
          <Controller
            name="first_day_of_week"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={disabled}
              >
                <SelectTrigger id="first_day_of_week" className="w-full">
                  <SelectValue placeholder={t('firstDayOfWeek')} />
                </SelectTrigger>
                <SelectContent>
                  {FIRST_DAY_OPTIONS.map((day) => (
                    <SelectItem key={day} value={day}>
                      {t(`days.${day}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>

        {/* Date format */}
        <div className="space-y-2">
          <Label htmlFor="date_format">{t('dateFormat')}</Label>
          <Controller
            name="date_format"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={disabled}
              >
                <SelectTrigger id="date_format" className="w-full">
                  <SelectValue placeholder={t('dateFormat')} />
                </SelectTrigger>
                <SelectContent>
                  {DATE_FORMAT_OPTIONS.map((fmt) => (
                    <SelectItem key={fmt} value={fmt}>
                      {fmt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </CardContent>
    </Card>
  );
}
