export interface EmployeeQuery {
  search?: string;
  department_id?: string;
  position_id?: string;
  status?: string;
  level?: string;
  contract_type?: string;
  sort_by: string;
  sort_order: 'asc' | 'desc';
  page: number;
  per_page: number;
}
