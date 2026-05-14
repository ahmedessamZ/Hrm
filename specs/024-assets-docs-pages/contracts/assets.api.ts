/**
 * M24 contract — Asset API client and TanStack Query hook signatures.
 *
 * This file is **declarative**. It defines the shapes that
 * `apps/web/lib/api/dashboard/assets.ts` and
 * `apps/web/lib/hooks/dashboard/useAssets.ts` must implement during
 * `/speckit-implement`. Component authors and hook authors can compile
 * against these signatures in parallel.
 *
 * @see specs/024-assets-docs-pages/plan.md → Phase 1 → contracts
 */

import type {
  AdminAssetResource,
  AssetStatus,
  AssetCondition,
  AssigneeSummary,
  PaginatedResponse,
} from '@hrm/types';
import type {
  CreateAssetDto,
  UpdateAssetDto,
  AssignAssetDto,
} from '@hrm/dto';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';

// ---------------------------------------------------------------------------
// Filter state
// ---------------------------------------------------------------------------

export interface AssetFilterState {
  search?: string;
  category?: string;
  status?: AssetStatus;
  condition?: AssetCondition;
  sort_by?: 'name' | 'category' | 'status' | 'purchase_date' | 'created_at';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

// ---------------------------------------------------------------------------
// Query key factory
// ---------------------------------------------------------------------------

export const assetsKeys = {
  all: ['assets'] as const,
  list: (filters: AssetFilterState) =>
    [...assetsKeys.all, 'list', filters] as const,
  detail: (id: string) => [...assetsKeys.all, 'detail', id] as const,
} as const;

// ---------------------------------------------------------------------------
// API client functions
//
// All functions go through `apiFetch` and return unwrapped data
// (the response envelope is unwrapped at the hook boundary).
// ---------------------------------------------------------------------------

export declare function listAssets(
  filters: AssetFilterState,
): Promise<PaginatedResponse<AdminAssetResource>>;

export declare function getAsset(id: string): Promise<AdminAssetResource>;

export declare function createAsset(
  data: CreateAssetDto,
): Promise<AdminAssetResource>;

export declare function updateAsset(
  id: string,
  data: UpdateAssetDto,
): Promise<AdminAssetResource>;

export declare function deleteAsset(id: string): Promise<void>;

export declare function assignAsset(
  id: string,
  data: AssignAssetDto,
): Promise<AdminAssetResource>;

export declare function returnAsset(id: string): Promise<AdminAssetResource>;

/**
 * Light-weight employee list used to power the AssignDialog combobox.
 * Reuses `/admin/employees?per_page=200`. Returns the trimmed shape only.
 */
export interface EmployeeOption {
  id: string;
  name: string;
  employee_id: string;
}
export declare function listEmployeeOptions(
  search?: string,
): Promise<EmployeeOption[]>;

// ---------------------------------------------------------------------------
// React Query hook signatures
// ---------------------------------------------------------------------------

export declare function useAssets(
  filters: AssetFilterState,
): UseQueryResult<PaginatedResponse<AdminAssetResource>>;

export declare function useAsset(
  id: string,
): UseQueryResult<AdminAssetResource>;

export declare function useEmployeeOptions(
  search?: string,
): UseQueryResult<EmployeeOption[]>;

/** All mutation hooks invalidate `assetsKeys.all`; the detail-affecting ones also invalidate `assetsKeys.detail(id)`. */
export declare function useCreateAsset(): UseMutationResult<
  AdminAssetResource,
  Error,
  CreateAssetDto
>;

export declare function useUpdateAsset(
  id: string,
): UseMutationResult<AdminAssetResource, Error, UpdateAssetDto>;

export declare function useDeleteAsset(): UseMutationResult<void, Error, string>;

export declare function useAssignAsset(): UseMutationResult<
  AdminAssetResource,
  Error,
  { id: string; data: AssignAssetDto }
>;

export declare function useReturnAsset(): UseMutationResult<
  AdminAssetResource,
  Error,
  string
>;

// ---------------------------------------------------------------------------
// Re-exports for ergonomic imports inside M024 components
// ---------------------------------------------------------------------------

export type {
  AdminAssetResource,
  AssetStatus,
  AssetCondition,
  AssigneeSummary,
  CreateAssetDto,
  UpdateAssetDto,
  AssignAssetDto,
};
