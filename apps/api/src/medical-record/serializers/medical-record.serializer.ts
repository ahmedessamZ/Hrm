import { Prisma } from '@prisma/client';

type MedicalRecordWithEmployee = Prisma.MedicalRecordGetPayload<{
  include: { employee: true };
}>;

export function serializeMedicalRecord(record: MedicalRecordWithEmployee) {
  return {
    id: record.id,
    employee: {
      id: record.employee.id,
      name: record.employee.name,
      employee_id: record.employee.employeeId,
    },
    insurance_status:   record.insuranceStatus,
    insurance_relation: record.insuranceRelation,
    insurance_number:   record.insuranceNumber,
    annual_cost:        Number(record.annualCost),
    monthly_cost:       Number(record.monthlyCost),
    activation_date:    record.activationDate?.toISOString().split('T')[0] ?? null,
    deactivation_date:  record.deactivationDate?.toISOString().split('T')[0] ?? null,
    notes:              record.notes,
    created_at:         record.createdAt.toISOString(),
    updated_at:         record.updatedAt.toISOString(),
  };
}
