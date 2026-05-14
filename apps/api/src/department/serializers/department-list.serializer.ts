import type { DepartmentListItem, DepartmentChildRef } from '@hrm/types';

interface DepartmentRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  parent?: { id: string; name: string } | null;
  children?: Array<{
    id: string;
    name: string;
    _count: { employees: number; positions: number };
  }>;
  _count: {
    employees: number;
    positions: number;
  };
}

export function serializeDepartmentList(row: DepartmentRow): DepartmentListItem & { children?: DepartmentChildRef[] } {
  const base: DepartmentListItem = {
    id: row.id,
    name: row.name,
    description: row.description,
    parent: row.parent ? { id: row.parent.id, name: row.parent.name } : null,
    employees_count: row._count.employees,
    positions_count: row._count.positions,
    is_active: row.isActive,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };

  if (row.children) {
    return {
      ...base,
      children: row.children.map((child) => ({
        id: child.id,
        name: child.name,
        employees_count: child._count.employees,
        positions_count: child._count.positions,
      })),
    };
  }

  return base;
}
