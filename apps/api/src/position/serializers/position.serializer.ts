import type { PositionResource } from '@hrm/types';

interface PositionRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  department: { id: string; name: string };
  _count: { employees: number };
}

export function serializePosition(row: PositionRow): PositionResource {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    department: { id: row.department.id, name: row.department.name },
    employees_count: row._count.employees,
    is_active: row.isActive,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}
