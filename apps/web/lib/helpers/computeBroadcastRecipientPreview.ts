import type {
  BroadcastTargetMode,
  BroadcastRecipientPreview,
} from '@/lib/types/broadcast-target';

/**
 * Pure helper — renders the recipient-preview model from the current target
 * mode and the (possibly still loading) department-aggregate count.
 *
 * - `kind: 'all'` → no count needed.
 * - `kind: 'department'` → `total` is the deduped sum of employees across the
 *   selected departments, computed by `useRecipientCountForDepartments`.
 *   `isLoading: true` when any of the parallel queries is still resolving.
 * - `kind: 'individual'` → `total` is just `employee_ids.length`.
 *
 * No side effects. Tested at `__tests__/computeBroadcastRecipientPreview.test.ts`.
 */
export function computeBroadcastRecipientPreview(
  mode: BroadcastTargetMode,
  /** From `useRecipientCountForDepartments(deptIds)`; `undefined` while any of
   *  the parallel queries is loading. */
  deptTotal: number | undefined,
): BroadcastRecipientPreview {
  switch (mode.kind) {
    case 'all':
      return { kind: 'all' };
    case 'department':
      return {
        kind: 'department',
        total: deptTotal ?? 0,
        departments: mode.department_ids.length,
        isLoading: deptTotal === undefined,
      };
    case 'individual':
      return { kind: 'individual', total: mode.employee_ids.length };
  }
}
