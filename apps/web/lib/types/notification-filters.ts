/**
 * URL-syncable filter state for the Notifications page.
 *
 * `type` enum follows the M13 backend (`announcement | reminder | alert | system`)
 * per spec clarification 6 / research finding R1.
 *
 * `target_type` filter restricts to `all | department | individual` plus an
 * `any` sentinel meaning "no filter". `position` is intentionally omitted from
 * the M26 UI (research finding R2).
 */

export type NotificationType =
  | 'announcement'
  | 'reminder'
  | 'alert'
  | 'system';

export interface NotificationFilterState {
  search: string;
  type: NotificationType | 'all';
  /** 'any' = no filter; M26 UI omits 'position' even though M13 supports it (R2). */
  target_type: 'all' | 'department' | 'individual' | 'any';
  page: number;
  /** Default 15 — backend QueryNotificationSchema default. */
  limit: number;
}

export function defaultNotificationFilterState(): NotificationFilterState {
  return {
    search: '',
    type: 'all',
    target_type: 'any',
    page: 1,
    limit: 15,
  };
}

const NOTIFICATION_TYPES: ReadonlySet<string> = new Set([
  'announcement',
  'reminder',
  'alert',
  'system',
]);

const VISIBLE_TARGET_TYPES: ReadonlySet<string> = new Set([
  'all',
  'department',
  'individual',
]);

function pickString(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}

export function notificationFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): NotificationFilterState {
  const defaults = defaultNotificationFilterState();
  const search = pickString(params, 'search') ?? '';

  const typeRaw = pickString(params, 'type');
  const type =
    typeRaw && NOTIFICATION_TYPES.has(typeRaw)
      ? (typeRaw as NotificationType)
      : defaults.type;

  const targetRaw = pickString(params, 'target');
  const target_type =
    targetRaw && VISIBLE_TARGET_TYPES.has(targetRaw)
      ? (targetRaw as 'all' | 'department' | 'individual')
      : defaults.target_type;

  const pageRaw = pickString(params, 'page');
  const page = pageRaw ? Math.max(1, Number(pageRaw) || 1) : defaults.page;

  const limitRaw = pickString(params, 'limit');
  const limit = limitRaw
    ? Math.min(100, Math.max(1, Number(limitRaw) || defaults.limit))
    : defaults.limit;

  return { search, type, target_type, page, limit };
}

export function notificationFilterToSearchParams(
  filters: NotificationFilterState,
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.type !== 'all') params.set('type', filters.type);
  if (filters.target_type !== 'any') params.set('target', filters.target_type);
  if (filters.page > 1) params.set('page', String(filters.page));
  if (filters.limit !== 15) params.set('limit', String(filters.limit));
  return params;
}
