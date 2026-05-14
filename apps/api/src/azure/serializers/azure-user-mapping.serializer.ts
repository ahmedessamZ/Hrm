import type { AzureUserMapping, Employee, Department, Position } from '@prisma/client';
import type { GraphUser } from '../services/azure-graph.service';

type EmployeeWithRelations = Employee & {
  department?: Department | null;
  position?: Position | null;
};

export function serializeAzureUserMapping(
  mapping: AzureUserMapping,
  employee?: EmployeeWithRelations,
  graphUser?: GraphUser,
  managerId?: string | null,
) {
  return {
    id: mapping.id,
    azure_object_id: mapping.azureObjectId,
    azure_upn: mapping.azureUpn,
    display_name: graphUser?.displayName ?? null,
    account_enabled: graphUser?.accountEnabled ?? null,
    license_count: graphUser?.assignedLicenses?.length ?? 0,
    employee: employee
      ? {
          id: employee.id,
          name: employee.name,
          department: (employee.department as Department | null)?.name ?? null,
          position: (employee.position as Position | null)?.name ?? null,
          status: employee.status,
        }
      : null,
    last_synced_at: mapping.lastSyncedAt?.toISOString() ?? null,
    // Detail-only fields (present when graphUser is provided)
    manager_id: managerId ?? null,
    manager_upn: null,
    licenses: (graphUser?.assignedLicenses ?? []).map((l) => ({
      sku_id: l.skuId,
    })),
  };
}
