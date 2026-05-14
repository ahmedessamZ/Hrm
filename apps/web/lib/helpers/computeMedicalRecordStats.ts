// M25 — Pure helper. Aggregates a list of medical records into the 5 V2 stat
// tiles consumed by `MedicalRecordStats` and `MedicalRecordFilterChips`.
//
// Called with the unbounded `?limit=100` cache returned by
// `listMedicalRecords({ limit: 100 })` in `useMedicalRecordStats`. Switch to
// a backend `meta.totals` extension once any deployment exceeds 100 records.

import type { MedicalRecordResource } from '@hrm/types';

export interface MedicalRecordStats {
  total: number;
  done: number;
  pending: number;
  notApplicable: number;
  /** Sum of `annual_cost` across every record, rounded to 2 decimals. */
  totalAnnualCost: number;
}

export function computeMedicalRecordStats(
  records: readonly MedicalRecordResource[],
): MedicalRecordStats {
  let done = 0;
  let pending = 0;
  let notApplicable = 0;
  let totalAnnualCost = 0;

  for (const record of records) {
    if (record.insurance_status === 'done') done += 1;
    else if (record.insurance_status === 'pending') pending += 1;
    else if (record.insurance_status === 'not_applicable') notApplicable += 1;

    // `annual_cost` is `number` per @hrm/types — Prisma `Decimal` already
    // serialized at the API boundary. Treat NaN defensively.
    const cost = Number(record.annual_cost);
    if (Number.isFinite(cost)) totalAnnualCost += cost;
  }

  return {
    total: records.length,
    done,
    pending,
    notApplicable,
    totalAnnualCost: Math.round(totalAnnualCost * 100) / 100,
  };
}
