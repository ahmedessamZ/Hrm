import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';

@Injectable()
export class EmployeeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as AuthUser | undefined;

    if (user?.type !== 'employee') {
      throw new ForbiddenException('Employee access required');
    }

    return true;
  }
}
