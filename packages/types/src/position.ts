// M05 — Position response types

export interface PositionDepartmentRef {
  id: string;
  name: string;
}

export interface PositionResource {
  id: string;
  name: string;
  description: string | null;
  department: PositionDepartmentRef;
  employees_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
