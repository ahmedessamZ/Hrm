import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { ROLES } from '../../rbac/constants/roles';
import { RbacService } from '../../rbac/services/rbac.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as AuthUser;

    const userRoles = await this.rbacService.getUserRoles(req, user.id, user.type);

    // Super-admin satisfies any @Roles() requirement.
    if (userRoles.includes(ROLES.SUPER_ADMIN)) return true;

    if (!requiredRoles.some((role) => userRoles.includes(role))) {
      throw new ForbiddenException('Insufficient role');
    }

    return true;
  }
}
