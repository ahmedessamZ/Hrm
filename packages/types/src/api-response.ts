export interface ApiResponse<T = unknown> {
  status: boolean;
  message: string;
  data: T | null;
  meta?: PaginationMeta;
  /**
   * Non-blocking operational warning attached to a successful response.
   * Example: M08 emits this when a duplicate-scope holiday is created.
   * Present only when the server has something advisory to communicate;
   * consumers that don't need warnings can ignore the field entirely.
   */
  warning?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * Values in `errors` are either:
 *  - `string[]` — validation messages for a field (standard shape for 422 / most 409s)
 *  - `number`   — contextual counts attached to a 409 delete-protection error
 *                 (e.g. `employees_count: 15`, `children_count: 1`). See M05 spec.
 */
export type ApiErrorValue = string[] | number;

export interface ApiErrorResponse {
  status: boolean;
  message: string;
  errors?: Record<string, ApiErrorValue>;
}
