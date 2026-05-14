/**
 * Phase 1 contract — frontend signatures for attendance API client + hooks.
 *
 * Spec: specs/021-attendance-pages/spec.md
 * Plan: specs/021-attendance-pages/plan.md
 *
 * This file is the agreed-upon TypeScript contract between the API-client
 * authors and the hook/component authors. Implementations live in:
 *   - apps/web/lib/api/dashboard/attendance.ts        (functions below)
 *   - apps/web/lib/hooks/dashboard/useAttendance.ts   (hooks below)
 *
 * Do NOT import this file in app code — it documents the contract; it is not
 * shipped. The actual types are imported from @hrm/types and @hrm/dto.
 *
 * NAMING NOTE — As-shipped, the wire-level types live in `@hrm/types` under
 * different names than this contract uses. The mapping is:
 *
 *   Contract name         →  Shipped name in `@hrm/types`
 *   --------------------     ------------------------------
 *   AttendanceRecord      →  AttendanceResource
 *   AttendanceStats       →  AdminAttendanceStatsResponse
 *
 * This file kept the spec-era names for readability. The implementation in
 * `apps/web/lib/api/dashboard/attendance.ts` and `apps/web/lib/hooks/dashboard/
 * useAttendance.ts` uses the shipped names. Do not rename in `@hrm/types` to
 * match this file — adjust this file if it ever becomes a code dependency.
 */

// NOTE: AttendanceStats response shape is the SHIPPED M06 contract — 5 fields,
// today-only ({ checked_in_today, total_active_employees, absent_today,
// late_today, average_hours_today }). The 6-card spec from the original draft
// is reconciled in spec.md's plan-time follow-ups (Session 2026-04-30) and
// data-model.md. The hook `getAttendanceStats()` takes no params.

import type {
  AttendanceRecord,
  AttendanceStats,
  ApiResponse,
  PaginatedResponse,
} from '@hrm/types';
import type {
  CreateAttendanceDto,
  UpdateAttendanceDto,
} from '@hrm/dto';

// ─── Filter / query state ─────────────────────────────────────────────────

export type AttendanceFilterState = {
  date_from: string;            // YYYY-MM-DD
  date_to: string;              // YYYY-MM-DD
  employee_id: string | null;
  department_id: string | null;
  page: number;
  per_page: 10 | 20 | 50;
  sort_by: 'date' | 'created_at';
  sort_order: 'asc' | 'desc';
};

// ─── Query-key factory ────────────────────────────────────────────────────

export const attendanceKeys = {
  all: ['attendance'] as const,
  list: (filters: AttendanceFilterState) =>
    ['attendance', 'list', filters] as const,
  stats: () => ['attendance', 'stats'] as const,
  byEmployeeAndDate: (employee_id: string, date: string) =>
    ['attendance', 'lookup', employee_id, date] as const,
};

// ─── API client functions ─────────────────────────────────────────────────

export interface AttendanceApi {
  /** GET /admin/attendance — paginated. Returns the unwrapped data + meta. */
  listAttendance(
    filters: AttendanceFilterState
  ): Promise<PaginatedResponse<AttendanceRecord>>;

  /** GET /admin/attendance/stats — today snapshot (no params). */
  getAttendanceStats(): Promise<ApiResponse<AttendanceStats>>;

  /**
   * GET /admin/attendance with employee_id + date filters; expected to return
   * 0 or 1 results. Used by the 409 → edit-pivot flow.
   */
  getAttendanceByEmployeeAndDate(
    employee_id: string,
    date: string
  ): Promise<AttendanceRecord | null>;

  /** POST /admin/attendance — manual entry. May throw 409 ApiError. */
  createAttendance(
    payload: CreateAttendanceDto
  ): Promise<ApiResponse<AttendanceRecord>>;

  /** PUT /admin/attendance/:id — update. */
  updateAttendance(
    id: string,
    payload: UpdateAttendanceDto
  ): Promise<ApiResponse<AttendanceRecord>>;
}

// ─── TanStack Query hooks ─────────────────────────────────────────────────

import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';

export interface UseAttendanceHooks {
  /** Subscribes to the paginated list with the given filters. */
  useAttendanceList(
    filters: AttendanceFilterState
  ): UseQueryResult<PaginatedResponse<AttendanceRecord>>;

  /** Subscribes to the today-stats snapshot. Gated by the caller on `attendance.view-reports`. */
  useAttendanceStats(): UseQueryResult<AttendanceStats>;

  /** Lazy lookup; used inside the 409 pivot. Disabled by default. */
  useAttendanceByEmployeeAndDate(
    employee_id: string | null,
    date: string | null
  ): UseQueryResult<AttendanceRecord | null>;

  /** Create-mutation. Invalidates list + stats on success. */
  useCreateAttendance(): UseMutationResult<
    ApiResponse<AttendanceRecord>,
    Error,
    CreateAttendanceDto
  >;

  /** Update-mutation. Invalidates list on success. */
  useUpdateAttendance(): UseMutationResult<
    ApiResponse<AttendanceRecord>,
    Error,
    { id: string; payload: UpdateAttendanceDto }
  >;
}

// ─── Error contract ────────────────────────────────────────────────────────

/**
 * The 409 raised by createAttendance carries one of two messageKey hints,
 * resolved server-side by the i18n interceptor:
 *
 *   - 'attendance.duplicate_record' — the (employee, date) pair already has a row.
 *   - 'attendance.workplan_required' — employee has no active work plan; cannot compute status.
 *
 * Components branch on the ApiError's `errors` field (when present) or on
 * status === 409 + the translated message. The pivot to edit-mode is triggered
 * only by the duplicate_record case.
 */
