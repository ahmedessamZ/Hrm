// M12 — Medical Insurance resource types

export type InsuranceStatus = 'not_applicable' | 'pending' | 'done';
export type InsuranceRelation = 'self' | 'spouse' | 'child' | 'parent';

export interface MedicalRecordResource {
  id: string;
  employee: {
    id: string;
    name: string;
    employee_id: string;
  };
  insurance_status: InsuranceStatus;
  insurance_relation: InsuranceRelation;
  insurance_number: string | null;
  annual_cost: number;
  monthly_cost: number;
  activation_date: string | null;
  deactivation_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
