'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEmployeesSelect } from '@/lib/hooks/dashboard/useEmployees';
import { buttonVariants } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Props {
  value: string | null;
  onChange: (employeeId: string | null) => void;
  disabled?: boolean;
}

/**
 * Typeahead employee picker (M21 — replaces free-text attendance search; backend
 * `AttendanceQuerySchema` only accepts `employee_id`).
 */
export function EmployeeFilterCombobox({ value, onChange, disabled }: Props) {
  const t = useTranslations('attendance.filters');
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { data: employees, isLoading } = useEmployeesSelect();

  const selected = employees?.find((e) => e.id === value) ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(buttonVariants({ variant: 'outline' }), 'min-w-[14rem] justify-between')}
      >
          <span className="truncate text-start">
            {selected ? (
              <>
                {selected.name}{' '}
                <span className="text-muted-foreground font-mono text-xs">
                  {selected.employee_id}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{t('employee_placeholder')}</span>
            )}
          </span>
          <span className="ms-2 flex items-center gap-1">
            {selected && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label={t('clear')}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onChange(null);
                  }
                }}
                className="text-muted-foreground hover:text-foreground inline-flex h-4 w-4 items-center justify-center rounded-sm"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </span>
            )}
            <ChevronsUpDown className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
          </span>
      </PopoverTrigger>
      <PopoverContent className="w-[20rem] p-0" align="start">
        <Command>
          <CommandInput placeholder={tCommon('search')} />
          <CommandList>
            {isLoading ? (
              <CommandEmpty>{tCommon('loading')}</CommandEmpty>
            ) : (
              <CommandEmpty>{tCommon('no_results')}</CommandEmpty>
            )}
            {employees && employees.length > 0 && (
              <CommandGroup>
                {employees.map((e) => (
                  <CommandItem
                    key={e.id}
                    value={`${e.name} ${e.employee_id}`}
                    onSelect={() => {
                      onChange(e.id);
                      setOpen(false);
                    }}
                    className="flex items-center gap-2"
                  >
                    <Check
                      className={cn(
                        'h-4 w-4',
                        value === e.id ? 'opacity-100' : 'opacity-0',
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
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
