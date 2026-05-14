// M04 — Pagination helper type

import { PaginationMeta } from './api-response';

export type { PaginationMeta };

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}
