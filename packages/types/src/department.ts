// M05 — Department response types

export interface DepartmentParentRef {
  id: string;
  name: string;
}

export interface DepartmentChildRef {
  id: string;
  name: string;
  employees_count: number;
  positions_count: number;
}

export interface DepartmentListItem {
  id: string;
  name: string;
  description: string | null;
  parent: DepartmentParentRef | null;
  employees_count: number;
  positions_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DepartmentResource extends DepartmentListItem {
  /** Present only when `include_children=true` on list/detail queries. */
  children?: DepartmentChildRef[];
}
