// M10 — Asset response types
// Shapes here mirror the API contracts exactly (snake_case keys) and are consumed
// by apps/web (M24) and any external client. The Nest service is responsible for
// serializing Prisma (camelCase) results into this shape.

export type AssetStatus = 'available' | 'assigned' | 'under_repair' | 'retired';
export type AssetCondition = 'excellent' | 'good' | 'fair' | 'poor';

/** Nested on AdminAssetResource when the asset is currently assigned. */
export interface AssigneeSummary {
  id: string;
  name: string;
  employee_id: string;
}

/** Full admin-facing resource. Returned by /api/v1/admin/assets/* endpoints. */
export interface AdminAssetResource {
  id: string;
  asset_id: string;
  name: string;
  description: string | null;
  serial_number: string;
  brand: string | null;
  model: string | null;
  location: string | null;
  category: string;
  status: AssetStatus;
  condition: AssetCondition;
  is_active: boolean;
  purchase_date: string | null;
  purchase_cost: number | null;
  warranty_months: number | null;
  warranty_expires_at: string | null;
  assigned_to: AssigneeSummary | null;
  assigned_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Slim employee-facing resource. Returned by /api/v1/employee/assets.
 * Intentionally omits: asset_id, brand, model, location, warranty_*,
 * status, is_active, purchase_cost, purchase_date, assigned_to, created_at, updated_at.
 */
export interface EmployeeAssetResource {
  id: string;
  name: string;
  description: string | null;
  serial_number: string;
  category: string;
  condition: AssetCondition;
  assigned_at: string;
}
