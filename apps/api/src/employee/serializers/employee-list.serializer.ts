import { Employee, Department, Position, File } from '@prisma/client';
import { EmployeeListResource } from '@hrm/types';
import { StorageService } from '../../storage/storage.service';

type EmployeeWithListRelations = Employee & {
  department: Department;
  position: Position;
  avatar: File | null;
};

export function serializeEmployeeList(
  employee: EmployeeWithListRelations,
  storageService: StorageService,
): EmployeeListResource {
  return {
    id: employee.id,
    employee_id: employee.employeeId,
    name: employee.name,
    email: employee.email,
    phone: employee.phone,
    department: { id: employee.department.id, name: employee.department.name },
    position: { id: employee.position.id, name: employee.position.name },
    level: employee.level as EmployeeListResource['level'],
    status: employee.status as EmployeeListResource['status'],
    avatar: employee.avatar
      ? { id: employee.avatar.id, url: storageService.getUrl(employee.avatar) }
      : null,
    company_date_of_joining: employee.companyDateOfJoining.toISOString().split('T')[0],
  };
}
