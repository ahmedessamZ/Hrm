export interface LeaveMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface LeavePageResult<T> {
  data: T[];
  meta: LeaveMeta;
}
