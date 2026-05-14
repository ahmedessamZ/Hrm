/**
 * M24 contract — RBAC permission keys consumed by Asset & Document UI.
 *
 * Mirrored from `apps/api/src/rbac/constants/permissions.ts` (verified at
 * plan time). The frontend never imports from `apps/api/src/`; this is a
 * hand-written mirror.
 *
 * Used by `usePermission().can(PERMISSIONS.X)` in:
 *   - AssetTable row actions (Edit, Delete)
 *   - AssetDetailCard buttons (Edit, Delete, Assign, Return)
 *   - "Add Asset" / "Upload Document" / "New Folder" entry-point buttons
 *   - DocumentList row actions (Edit, Assign, Delete)
 *   - FolderTree context menu (Rename, Delete)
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
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
