/**
 * RBAC permission keys consumed by M024 UI.
 *
 * Mirrored by hand from `apps/api/src/rbac/constants/permissions.ts` — the
 * frontend never imports from `apps/api/src/`. Used by `usePermission().can(PERMISSIONS.X)`
 * to gate action buttons and routes.
 */

export const PERMISSIONS = {
  ASSETS_VIEW: 'assets.view',
  ASSETS_CREATE: 'assets.create',
  ASSETS_UPDATE: 'assets.update',
  ASSETS_DELETE: 'assets.delete',
  ASSETS_ASSIGN: 'assets.assign',

  DOCUMENTS_VIEW: 'documents.view',
  DOCUMENTS_CREATE: 'documents.create',
  DOCUMENTS_UPDATE: 'documents.update',
  DOCUMENTS_DELETE: 'documents.delete',
  DOCUMENTS_ASSIGN: 'documents.assign',

  HOLIDAYS_VIEW: 'holidays.view',
  HOLIDAYS_CREATE: 'holidays.create',
  HOLIDAYS_UPDATE: 'holidays.update',
  HOLIDAYS_DELETE: 'holidays.delete',

  NOTIFICATIONS_VIEW: 'notifications.view',
  NOTIFICATIONS_SEND: 'notifications.send',
  NOTIFICATIONS_MANAGE: 'notifications.manage',

  SETTINGS_VIEW: 'settings.view',
  SETTINGS_UPDATE: 'settings.update',

  AZURE_USERS_VIEW: 'azure-users.view',
  AZURE_USERS_MANAGE: 'azure-users.manage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
