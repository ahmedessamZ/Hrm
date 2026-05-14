import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ROLES } from '../../rbac/constants/roles';
import { RbacService } from '../../rbac/services/rbac.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermissions || requiredPermissions.length === 0) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as AuthUser;

    // Super-admin bypass: skip the permission check entirely.
    const userRoles = await this.rbacService.getUserRoles(req, user.id, user.type);
    if (userRoles.includes(ROLES.SUPER_ADMIN)) return true;

    const userPermissions = await this.rbacService.getUserPermissions(req, user.id, user.type);

    if (!requiredPermissions.every((perm) => userPermissions.includes(perm))) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
