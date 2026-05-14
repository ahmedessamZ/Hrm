/**
 * Broadcast target — discriminated union for type-safe form state.
 *
 * The BroadcastForm tracks target selection as a discriminated union internally
 * so the picker for one mode can't leak into the payload of another. The union
 * is serialized to the API's `{target_type, target_ids}` shape via
 * `serializeTargetMode` at submit time.
 *
 * M26 exposes three of M13's four target types: `all`, `department`, `individual`.
 * `position` is intentionally omitted (research finding R2).
 */

export type BroadcastTargetMode =
  | { kind: 'all' }
  | { kind: 'department'; department_ids: string[] }
  | { kind: 'individual'; employee_ids: string[] };

/**
 * Serialize the discriminated union to the API's flat shape.
 */
export function serializeTargetMode(mode: BroadcastTargetMode): {
  target_type: 'all' | 'department' | 'individual';
  target_ids: string[];
} {
  switch (mode.kind) {
    case 'all':
      return { target_type: 'all', target_ids: [] };
    case 'department':
      return { target_type: 'department', target_ids: mode.department_ids };
    case 'individual':
      return { target_type: 'individual', target_ids: mode.employee_ids };
  }
}

/**
 * Recipient preview model — drives `BroadcastRecipientPreview` component text.
 *
 * `kind: 'department'` carries `isLoading` because counting recipients across
 * N departments uses a parallel-fan-out hook (`useRecipientCountForDepartments`)
 * that may not have resolved all queries yet.
 */
export type BroadcastRecipientPreview =
  | { kind: 'all' }
  | {
      kind: 'department';
      total: number;
      departments: number;
      isLoading: boolean;
    }
  | { kind: 'individual'; total: number };
