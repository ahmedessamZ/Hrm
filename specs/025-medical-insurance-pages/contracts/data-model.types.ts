// Type aliases referenced by `medical-records.api.ts`.
// These get inlined into `apps/web/lib/api/dashboard/medical-records.ts` and
// `apps/web/lib/hooks/dashboard/useMedicalRecords.ts` at implementation time —
// the contract file imports them so the signatures compile in isolation.

import type { InsuranceStatus, InsuranceRelation } from '@hrm/types/medical-record';

export interface MedicalRecordFilterState {
  search?: string;
  insurance_status?: InsuranceStatus;
  insurance_relation?: InsuranceRelation;
  sort_by?: 'created_at' | 'annual_cost' | 'monthly_cost' | 'activation_date';
  sort_order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface MedicalRecordStats {
  total: number;
  done: number;
  pending: number;
  notApplicable: number;
  totalAnnualCost: number;
}
