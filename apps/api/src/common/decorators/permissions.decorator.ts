import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '../../rbac/constants/permissions';

export const PERMISSIONS_KEY = 'permissions';

export const Permissions = (...perms: PermissionKey[]): ReturnType<typeof SetMetadata> =>
  SetMetadata(PERMISSIONS_KEY, perms);
