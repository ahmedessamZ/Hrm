'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDepartments } from '@/lib/hooks/dashboard/useEmployees';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Props {
  value: string[];
  onChange: (departmentIds: string[]) => void;
  /** Render at full container width (used inside dialogs and forms). */
  full?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Multi-select chip combobox for department UUIDs.
 *
 * Used by `HolidayForm` (M26 — `departments[]` field; empty = company-wide)
 * and `BroadcastForm` (M26 — `target_ids[]` when target_type === 'department').
 *
 * **HTML structure note.** An earlier draft nested the chip remove-buttons
 * INSIDE a `<PopoverTrigger>` (which renders a `<button>`), creating nested
 * `<button>` elements — invalid HTML with inconsistent screen-reader behavior.
 * The current structure renders chips as siblings of the trigger, all inside
 * a single outline container, so each control is its own button.
 */
export function DepartmentMultiSelect({
  value,
  onChange,
  full = false,
  disabled,
  placeholder,
}: Props) {
  const t = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { data: departments, isLoading } = useDepartments();

  const selected = (departments ?? []).filter((d) => value.includes(d.id));

  const remove = (id: string) => onChange(value.filter((v) => v !== id));
  const toggle = (id: string) => {
    if (value.includes(id)) remove(id);
    else onChange([...value, id]);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        aria-disabled={disabled}
        className={cn(
          // Visual container matches `buttonVariants({ variant: 'outline' })`
          // without being a button itself — leaves the chip ✕ buttons + the
          // open-popover button as distinct, valid interactive elements.
          'border-input bg-background hover:bg-accent hover:text-accent-foreground',
          'inline-flex h-auto min-h-10 items-center gap-2 rounded-md border ps-2 pe-1 py-1.5 text-sm',
          'focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
          disabled && 'pointer-events-none opacity-50',
          full ? 'w-full' : 'min-w-[16rem]',
        )}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1">
          {selected.length === 0 ? (
            <span className="text-muted-foreground py-0.5 ps-1">
              {placeholder ?? t('select')}
            </span>
          ) : (
            selected.map((d) => (
              <Badge
                key={d.id}
                variant="secondary"
                className="inline-flex items-center gap-1 ps-2 pe-1 py-0.5"
              >
                <span className="text-xs">{d.name}</span>
                {!disabled && (
                  <button
                    type="button"
                    aria-label={t('clear')}
                    onClick={() => remove(d.id)}
                    className="text-muted-foreground hover:text-foreground inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </Badge>
            ))
          )}
        </div>
        <PopoverTrigger
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={placeholder ?? t('select')}
          disabled={disabled}
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'icon' }),
            'h-7 w-7 shrink-0',
          )}
        >
          <ChevronsUpDown
            className="text-muted-foreground h-4 w-4"
            aria-hidden="true"
          />
        </PopoverTrigger>
      </div>
      <PopoverContent className="w-[20rem] p-0" align="start">
        <Command>
          <CommandInput placeholder={t('search')} />
          <CommandList>
            {isLoading ? (
              <CommandEmpty>{t('loading')}</CommandEmpty>
            ) : (
              <CommandEmpty>{t('no_results')}</CommandEmpty>
            )}
            {departments && departments.length > 0 && (
              <CommandGroup>
                {departments.map((d) => {
                  const isSelected = value.includes(d.id);
                  return (
                    <CommandItem
                      key={d.id}
                      value={d.name}
                      onSelect={() => toggle(d.id)}
                      className="flex items-center gap-2"
                    >
                      <Check
                        className={cn(
                          'h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-sm">{d.name}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
