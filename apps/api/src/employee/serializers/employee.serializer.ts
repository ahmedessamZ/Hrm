import { Employee, Department, Position, File } from '@prisma/client';
import { EmployeeResource } from '@hrm/types';
import { StorageService } from '../../storage/storage.service';

type EmployeeWithRelations = Employee & {
  department: Department;
  position: Position;
  manager: Employee | null;
  avatar: File | null;
};

export function serializeEmployee(
  employee: EmployeeWithRelations,
  storageService: StorageService,
): EmployeeResource {
  return {
    id: employee.id,
    employee_id: employee.employeeId,
    name: employee.name,
    email: employee.email,
    personal_email: employee.personalEmail,
    phone: employee.phone,
    business_phone: employee.businessPhone,
    date_of_birth: employee.dateOfBirth?.toISOString().split('T')[0] ?? null,
    gender: employee.gender as EmployeeResource['gender'],
    marital_status: employee.maritalStatus as EmployeeResource['marital_status'],
    national_id: employee.nationalId,
    address: employee.address,
    emergency_contact_name: employee.emergencyContactName,
    emergency_contact_relation: employee.emergencyContactRelation,
    emergency_contact_phone: employee.emergencyContactPhone,
    department: { id: employee.department.id, name: employee.department.name },
    position: { id: employee.position.id, name: employee.position.name },
    manager: employee.manager
      ? {
          id: employee.manager.id,
          name: employee.manager.name,
          employee_id: employee.manager.employeeId,
        }
      : null,
    level: employee.level as EmployeeResource['level'],
    contract_type: employee.contractType as EmployeeResource['contract_type'],
    company_date_of_joining: employee.companyDateOfJoining.toISOString().split('T')[0],
    status: employee.status as EmployeeResource['status'],
    social_insurance_status: employee.socialInsuranceStatus as EmployeeResource['social_insurance_status'],
    social_insurance_number: employee.socialInsuranceNumber,
    avatar: employee.avatar
      ? storageService.toFileResource(employee.avatar)
      : null,
    created_at: employee.createdAt.toISOString(),
    updated_at: employee.updatedAt.toISOString(),
  };
}
