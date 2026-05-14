import type { DepartmentResource } from '@hrm/types';
import { serializeDepartmentList } from './department-list.serializer';

// Department detail serializer — uses the same shape as the list item.
// `include_children` extends the shape with a `children` array (handled by list serializer).
export function serializeDepartment(row: Parameters<typeof serializeDepartmentList>[0]): DepartmentResource {
  return serializeDepartmentList(row);
}
