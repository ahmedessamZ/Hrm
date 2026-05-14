'use client';

import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DepartmentMultiSelect } from '@/components/shared/DepartmentMultiSelect';
import { EmployeeMultiSelect } from './EmployeeMultiSelect';

export type BroadcastTargetType = 'all' | 'department' | 'individual';

interface Props {
  targetType: BroadcastTargetType;
  targetIds: string[];
  onTargetTypeChange: (next: BroadcastTargetType) => void;
  onTargetIdsChange: (ids: string[]) => void;
  disabled?: boolean;
  /** Inline error message (e.g., "Select at least one department"). */
  error?: string;
}

/**
 * Radio group for target type + conditional multi-select picker.
 *
 * - `all`        → no picker; nothing to choose.
 * - `department` → renders `DepartmentMultiSelect`.
 * - `individual` → renders `EmployeeMultiSelect`.
 *
 * Switching target type clears target_ids on the consumer side
 * (BroadcastForm wires this via a setValue call).
 */
export function BroadcastTargetField({
  targetType,
  targetIds,
  onTargetTypeChange,
  onTargetIdsChange,
  disabled,
  error,
}: Props) {
  const t = useTranslations('notifications.broadcast');

  return (
    <div className="space-y-3">
      <Label>{t('target')}</Label>
      <RadioGroup
        value={targetType}
        onValueChange={(v) => onTargetTypeChange(v as BroadcastTargetType)}
        disabled={disabled}
        className="grid grid-cols-1 gap-2 sm:grid-cols-3"
      >
        <Label
          htmlFor="target-all"
          className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm hover:bg-accent has-[:checked]:border-primary"
        >
          <RadioGroupItem value="all" id="target-all" />
          {t('targetAll')}
        </Label>
        <Label
          htmlFor="target-department"
          className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm hover:bg-accent has-[:checked]:border-primary"
        >
          <RadioGroupItem value="department" id="target-department" />
          {t('targetDepartment')}
        </Label>
        <Label
          htmlFor="target-individual"
          className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm hover:bg-accent has-[:checked]:border-primary"
        >
          <RadioGroupItem value="individual" id="target-individual" />
          {t('targetIndividual')}
        </Label>
      </RadioGroup>

      {targetType === 'department' && (
        <div>
          <Label className="text-xs text-muted-foreground">
            {t('selectDepartments')}
          </Label>
          <DepartmentMultiSelect
            value={targetIds}
            onChange={onTargetIdsChange}
            full
            disabled={disabled}
            placeholder={t('selectDepartmentsPlaceholder')}
          />
        </div>
      )}

      {targetType === 'individual' && (
        <div>
          <Label className="text-xs text-muted-foreground">
            {t('selectEmployees')}
          </Label>
          <EmployeeMultiSelect
            value={targetIds}
            onChange={onTargetIdsChange}
            full
            disabled={disabled}
            placeholder={t('selectEmployeesPlaceholder')}
          />
        </div>
      )}

      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}
