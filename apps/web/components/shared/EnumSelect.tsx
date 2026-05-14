'use client';

import { useId } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * Radix SelectValue cannot read item text when SelectContent is unmounted.
 * This component fixes that by always computing the display label itself and
 * passing it as explicit children to SelectValue — no portal lookup needed.
 *
 * Use instead of raw <Select> whenever the trigger must show a translated label
 * for the selected value (enum fields, filter dropdowns, etc.).
 */

export interface EnumSelectOption {
  value: string;
  label: string;
}

interface EnumSelectProps {
  value: string | undefined | null;
  onChange: (value: string | undefined) => void;
  options: EnumSelectOption[];
  /** Shown in the trigger when nothing is selected. */
  placeholder: string;
  /**
   * When provided, a first item with this label is rendered.
   * Selecting it calls onChange(undefined).
   * Use for optional form fields ("None") and filter dropdowns ("All statuses").
   */
  allLabel?: string;
  disabled?: boolean;
  /** Adds destructive border to the trigger. */
  error?: boolean;
  /** Extra classes applied to the SelectTrigger (e.g. width). Defaults to w-full. */
  className?: string;
}

export function EnumSelect({
  value: valueProp,
  onChange,
  options,
  placeholder,
  allLabel,
  disabled,
  error,
  className,
}: EnumSelectProps) {
  // Per-instance sentinel — never collides with a real option value.
  const none = `__enum_none__${useId()}`;
  const value: string | undefined = valueProp ?? undefined;
  const displayLabel = value
    ? (options.find((o) => o.value === value)?.label ?? placeholder)
    : (allLabel ?? placeholder);

  return (
    <Select
      value={value ?? (allLabel !== undefined ? none : undefined)}
      onValueChange={(v) => onChange(!v || v === none ? undefined : v)}
      disabled={disabled}
    >
      <SelectTrigger
        className={cn('w-full', error && 'border-destructive', className)}
        aria-invalid={error}
      >
        <SelectValue placeholder={allLabel ?? placeholder}>
          {displayLabel}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {allLabel !== undefined && (
          <SelectItem value={none}>{allLabel}</SelectItem>
        )}
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
