import { Employee, Department, Position, File } from '@prisma/client';
import { EmployeeResource } from '@hrm/types';
import { StorageService } from '../../storage/storage.service';
import { serializeEmployee } from './employee.serializer';

type EmployeeWithRelations = Employee & {
  department: Department;
  position: Position;
  manager: Employee | null;
  avatar: File | null;
};

export function serializeEmployeeProfile(
  employee: EmployeeWithRelations,
  storageService: StorageService,
): Omit<EmployeeResource, 'created_at' | 'updated_at'> & {
  created_at: string;
  updated_at: string;
} {
  // Reuse full serializer — profile is the same shape minus password_set_at
  // (which is never exposed in any serializer)
  return serializeEmployee(employee, storageService);
}
