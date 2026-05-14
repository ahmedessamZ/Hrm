'use client';

import { useLocale, useTranslations } from 'next-intl';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDate } from '@/lib/date';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MedicalRecordResource } from '@hrm/types';

interface Props {
  record: MedicalRecordResource;
  onEdit: () => void;
  onDelete: () => void;
}

export function MedicalRecordMobileCard({ record, onEdit, onDelete }: Props) {
  const t = useTranslations('medicalInsurance');
  const tStatus = useTranslations('medicalInsurance.status');
  const tRelation = useTranslations('medicalInsurance.relation');
  const tActions = useTranslations('medicalInsurance.actions');
  const locale = useLocale();

  return (
    <Card
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEdit();
        }
      }}
      tabIndex={0}
      role="button"
      className="focus-visible:ring-ring cursor-pointer focus-visible:outline-none focus-visible:ring-2"
    >
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{record.employee.name}</div>
            <div className="text-muted-foreground font-mono text-xs">
              {record.employee.employee_id}
            </div>
          </div>
          <DropdownMenu>
            {/*
              `render={<Button .../>}` is the Base UI v2 composition API
              (https://base-ui.com/react/handbook/composition). The
              `MenuPrimitive.Trigger` from `@base-ui/react/menu` does NOT
              accept Radix-style `asChild`. Matches the M21 / M24 pattern.
            */}
            <DropdownMenuTrigger
              onClick={(e) => e.stopPropagation()}
              aria-label={tActions('openMenu')}
              render={<Button variant="ghost" size="icon" />}
            >
              <MoreHorizontal className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
              >
                <Pencil className="me-2 h-4 w-4" />
                {tActions('edit')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                className="text-destructive"
              >
                <Trash2 className="me-2 h-4 w-4" />
                {tActions('delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            status={record.insurance_status}
            label={tStatus(record.insurance_status)}
          />
          <span
            className={cn(
              'border-border bg-muted text-muted-foreground inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium',
            )}
          >
            {tRelation(record.insurance_relation)}
          </span>
          {record.insurance_number && (
            <span className="text-muted-foreground font-mono text-xs">
              {record.insurance_number}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <div className="text-muted-foreground">{t('columns.annualCost')}</div>
            <div className="font-medium">
              {formatCurrency(Number(record.annual_cost), locale, 'EGP')}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">{t('columns.monthlyCost')}</div>
            <div className="font-medium">
              {formatCurrency(Number(record.monthly_cost), locale, 'EGP')}
            </div>
          </div>
          <div className="col-span-2">
            <div className="text-muted-foreground">
              {t('columns.activationDate')}
            </div>
            <div className="font-medium">
              {record.activation_date
                ? formatDate(record.activation_date, locale)
                : '—'}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
