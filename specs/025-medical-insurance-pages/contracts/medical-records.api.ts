// M25 — API Client + Hook Contracts
//
// This file declares the TypeScript signatures the UI components consume.
// It exists so component authors and hook authors can work in parallel and
// agree on the shapes before either side is implemented.
//
// Types come from `@hrm/types/medical-record`. Schemas come from `@hrm/dto/medical-record`.
// All HTTP calls go through `apps/web/lib/api/client.ts` (`apiFetch`) per
// `apps/web/.claude/rules/api-client.md`. Toasts are pushed via
// `useUIStore.pushToast()` per `state-management.md` — never `sonner` directly.

import type {
  MedicalRecord,
  CreateMedicalRecordPayload,
  UpdateMedicalRecordPayload,
} from '@hrm/types/medical-record';
import type { ApiResponse, PaginatedResponse } from '@hrm/types';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import type { MedicalRecordFilterState, MedicalRecordStats } from './data-model.types';

// =============================================================================
// API Client — apps/web/lib/api/dashboard/medical-records.ts
// =============================================================================
// Codebase convention: named function exports (per M24 plan note). NOT
// `medicalRecordsApi.list(...)` object exports.

export declare function listMedicalRecords(
  filters?: MedicalRecordFilterState,
  locale?: string,
): Promise<PaginatedResponse<MedicalRecord>>;

export declare function getMedicalRecord(
  id: string,
  locale?: string,
): Promise<ApiResponse<MedicalRecord>>;

export declare function getMedicalRecordsByEmployee(
  employeeId: string,
  locale?: string,
): Promise<ApiResponse<MedicalRecord[]>>;

export declare function createMedicalRecord(
  payload: CreateMedicalRecordPayload,
): Promise<ApiResponse<MedicalRecord>>;

export declare function updateMedicalRecord(
  id: string,
  payload: UpdateMedicalRecordPayload,
): Promise<ApiResponse<MedicalRecord>>;

export declare function deleteMedicalRecord(id: string): Promise<void>;

// =============================================================================
// Stats helper — apps/web/lib/helpers/computeMedicalRecordStats.ts
// =============================================================================
// Pure function. Aggregates a `MedicalRecord[]` page (called with the
// unbounded `?limit=100` stats cache) into the 5 V2 stat tiles.

export declare function computeMedicalRecordStats(
  records: MedicalRecord[],
): MedicalRecordStats;

// =============================================================================
// Hooks — apps/web/lib/hooks/dashboard/useMedicalRecords.ts
// =============================================================================

export declare function useMedicalRecords(
  filters?: MedicalRecordFilterState,
): UseQueryResult<PaginatedResponse<MedicalRecord>>;

export declare function useMedicalRecord(
  id: string,
): UseQueryResult<ApiResponse<MedicalRecord>>;

export declare function useMedicalRecordsByEmployee(
  employeeId: string,
): UseQueryResult<ApiResponse<MedicalRecord[]>>;

/**
 * Fetches the unbounded list (`?limit=100`) and derives stats client-side via
 * `computeMedicalRecordStats`. Cached `staleTime: 5 * 60 * 1000`. Re-used by
 * both `MedicalRecordStats` (5 tiles) and `MedicalRecordFilterChips` (chip counts).
 */
export declare function useMedicalRecordStats(): UseQueryResult<MedicalRecordStats>;

export declare function useCreateMedicalRecord(): UseMutationResult<
  ApiResponse<MedicalRecord>,
  Error,
  CreateMedicalRecordPayload
>;

export declare function useUpdateMedicalRecord(
  id: string,
): UseMutationResult<ApiResponse<MedicalRecord>, Error, UpdateMedicalRecordPayload>;

export declare function useDeleteMedicalRecord(): UseMutationResult<
  void,
  Error,
  string // record id
>;

// =============================================================================
// Query keys — exported for invalidation in callers
// =============================================================================

export declare const medicalRecordsKeys: {
  readonly all: readonly ['medical-records'];
  readonly lists: () => readonly ['medical-records', 'list'];
  readonly list: (
    filters: MedicalRecordFilterState,
  ) => readonly ['medical-records', 'list', MedicalRecordFilterState];
  readonly stats: () => readonly ['medical-records', 'stats'];
  readonly details: () => readonly ['medical-records', 'detail'];
  readonly detail: (id: string) => readonly ['medical-records', 'detail', string];
  readonly byEmployee: (
    employeeId: string,
  ) => readonly ['medical-records', 'employee', string];
};

// =============================================================================
// Mutation invalidation rules (documented; enforced inside each hook's
// `onSuccess`)
// =============================================================================
// - createMedicalRecord       → invalidate medicalRecordsKeys.all
// - updateMedicalRecord(id)   → invalidate lists(), stats(), detail(id),
//                                byEmployee(record.employee.id)
// - deleteMedicalRecord       → invalidate medicalRecordsKeys.all
//
// Toast on success / error via useUIStore.pushToast({ variant, title }).
// 422 errors map to RHF setError per api-client.md error table.
