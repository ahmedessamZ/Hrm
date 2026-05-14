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
  /** Show a clear (X) affordance on the trigger when an employee is selected. */
  clearable?: boolean;
  /** Render at full container width (used inside dialogs and forms). */
  full?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Searchable employee picker — extracted to `components/shared/` per the
 * design-system rule of three (M21 `EmployeeFilterCombobox` + M24 callers
 * + M25 `MedicalRecordForm`). Reuses the M21 `useEmployeesSelect()` hook
 * which fetches `/admin/employees?per_page=200`.
 *
 * The M21 `EmployeeFilterCombobox` is filter-shaped (always clearable, fixed
 * width); this component is form-shaped (clearable opt-in, container-width).
 */
export function EmployeeSelect({
  value,
  onChange,
  clearable = true,
  full = false,
  disabled,
  placeholder,
}: Props) {
  const t = useTranslations('common');
  const [open, setOpen] = useState(false);
  const { data: employees, isLoading } = useEmployeesSelect();

  const selected = employees?.find((e) => e.id === value) ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {/*
        Base UI's PopoverPrimitive.Trigger does NOT accept Radix-style `asChild`.
        Mirror M021's `EmployeeFilterCombobox` pattern: style the trigger
        directly with `buttonVariants(...)` and move all Button props
        (`role`, `aria-expanded`, `disabled`) onto the trigger itself.
      */}
      <PopoverTrigger
        type="button"
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(
          buttonVariants({ variant: 'outline' }),
          'justify-between',
          full ? 'w-full' : 'min-w-[14rem]',
        )}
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
            <span className="text-muted-foreground">
              {placeholder ?? t('select_employee')}
            </span>
          )}
        </span>
        <span className="ms-2 flex items-center gap-1">
          {clearable && selected && !disabled && (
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
          <CommandInput placeholder={t('search')} />
          <CommandList>
            {isLoading ? (
              <CommandEmpty>{t('loading')}</CommandEmpty>
            ) : (
              <CommandEmpty>{t('no_results')}</CommandEmpty>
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
