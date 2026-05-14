'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEmployeesSelect } from '@/lib/hooks/dashboard/useEmployees';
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
  onChange: (employeeIds: string[]) => void;
  full?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Multi-select chip combobox for employee UUIDs.
 *
 * Used by `BroadcastForm` when target_type === 'individual'. Stays in
 * `components/dashboard/notifications/` until rule-of-three is met (research
 * finding R6).
 *
 * **HTML structure note.** Mirrors `DepartmentMultiSelect`: chips and the
 * open-popover trigger are SIBLINGS inside an outline container, so the chip
 * remove buttons (each a real `<button>`) are not nested inside the trigger
 * button.
 */
export function EmployeeMultiSelect({
  value,
  onChange,
  full = false,
  disabled,
  placeholder,
}: Props) {
  const t = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { data: employees, isLoading } = useEmployeesSelect();

  const selected = (employees ?? []).filter((e) => value.includes(e.id));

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
              {placeholder ?? t('select_employee')}
            </span>
          ) : (
            selected.map((e) => (
              <Badge
                key={e.id}
                variant="secondary"
                className="inline-flex items-center gap-1 ps-2 pe-1 py-0.5"
              >
                <span className="text-xs">{e.name}</span>
                {!disabled && (
                  <button
                    type="button"
                    aria-label={t('clear')}
                    onClick={() => remove(e.id)}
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
          aria-label={placeholder ?? t('select_employee')}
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
            {employees && employees.length > 0 && (
              <CommandGroup>
                {employees.map((e) => {
                  const isSelected = value.includes(e.id);
                  return (
                    <CommandItem
                      key={e.id}
                      value={`${e.name} ${e.employee_id}`}
                      onSelect={() => toggle(e.id)}
                      className="flex items-center gap-2"
                    >
                      <Check
                        className={cn(
                          'h-4 w-4',
                          isSelected ? 'opacity-100' : 'opacity-0',
                        )}
                        aria-hidden="true"
                      />
                      <div className="flex flex-1 flex-col">
                        <span className="text-sm">{e.name}</span>
                        <span className="text-muted-foreground font-mono text-xs">
                          {e.employee_id}
                        </span>
                      </div>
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
