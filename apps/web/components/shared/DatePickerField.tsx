'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';

export interface DatePickerFieldProps {
  value: string | null | undefined;
  onChange: (val: string) => void;
  error?: boolean;
  placeholder: string;
  fromYear?: number;
  toYear?: number;
  fromDate?: Date;
}

const CURRENT_YEAR = new Date().getFullYear();

export function DatePickerField({
  value,
  onChange,
  error,
  placeholder,
  fromYear = CURRENT_YEAR - 80,
  toYear = CURRENT_YEAR + 5,
  fromDate,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const dateStr = typeof value === 'string' && value ? value : undefined;
  const selected = dateStr ? new Date(dateStr) : undefined;

  const effectiveFromYear = fromDate ? Math.max(fromYear, fromDate.getFullYear()) : fromYear;
  const defaultMonth = selected ?? fromDate ?? new Date(Math.min(CURRENT_YEAR - 25, toYear), 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={placeholder}
        className={cn(
          'flex h-10 w-full items-center rounded-md border border-input bg-background px-3 py-2 text-sm text-start focus:outline-none focus:ring-2 focus:ring-ring',
          error && 'border-destructive',
          !dateStr && 'text-muted-foreground'
        )}
      >
        {dateStr ?? placeholder}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" side="bottom" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={defaultMonth}
          captionLayout="dropdown"
          startMonth={new Date(effectiveFromYear, fromDate ? fromDate.getMonth() : 0)}
          endMonth={new Date(toYear, 11)}
          disabled={fromDate ? { before: fromDate } : undefined}
          onSelect={(d) => {
            if (!d) { onChange(''); setOpen(false); return; }
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            onChange(`${yyyy}-${mm}-${dd}`);
            setOpen(false);
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  );
}
