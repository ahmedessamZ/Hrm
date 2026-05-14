'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useMedicalRecordStats } from '@/lib/hooks/dashboard/useMedicalRecords';
import { cn } from '@/lib/utils';
import type { InsuranceStatus } from '@hrm/types';

interface Props {
  /** Current selection. `null` = "All" (no `?status=` filter). */
  value: InsuranceStatus | null;
  onChange: (next: InsuranceStatus | null) => void;
}

/**
 * V2 chip-row status filter. Renders a horizontally-scrollable row of
 * outline-button chips with a count `Badge` per chip. Selected chip carries
 * `aria-pressed="true"` and a default (filled) variant. Counts come from
 * the same `useMedicalRecordStats` cache that drives `MedicalRecordStats`.
 */
export function MedicalRecordFilterChips({ value, onChange }: Props) {
  const t = useTranslations('medicalInsurance');
  const tStatus = useTranslations('medicalInsurance.status');
  const { data: stats } = useMedicalRecordStats();

  const chips: Array<{
    key: InsuranceStatus | 'all';
    label: string;
    count: number;
  }> = [
    { key: 'all',            label: t('filters.all'),       count: stats?.total ?? 0 },
    { key: 'done',           label: tStatus('done'),         count: stats?.done ?? 0 },
    { key: 'pending',        label: tStatus('pending'),      count: stats?.pending ?? 0 },
    { key: 'not_applicable', label: tStatus('not_applicable'), count: stats?.notApplicable ?? 0 },
  ];

  return (
    <div
      className="-mx-2 flex flex-nowrap items-center gap-2 overflow-x-auto px-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label={t('filters.status')}
    >
      {chips.map((chip) => {
        const isActive =
          chip.key === 'all' ? value === null : value === chip.key;
        return (
          <Button
            key={chip.key}
            type="button"
            variant={isActive ? 'default' : 'outline'}
            size="sm"
            aria-pressed={isActive}
            onClick={() =>
              onChange(chip.key === 'all' ? null : (chip.key as InsuranceStatus))
            }
            className="shrink-0"
          >
            <span>{chip.label}</span>
            <Badge
              variant="secondary"
              className={cn(
                'ms-2 px-1.5 font-mono text-[10px]',
                isActive && 'bg-primary-foreground/15 text-primary-foreground',
              )}
            >
              {chip.count}
            </Badge>
          </Button>
        );
      })}
    </div>
  );
}
