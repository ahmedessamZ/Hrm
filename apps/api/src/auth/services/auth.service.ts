import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from './token.service';
import * as bcrypt from 'bcryptjs';
import { UserStatus } from '@hrm/types';
import type { AdminLoginDto, EmployeeLoginDto } from '@hrm/dto';
import type { AuthUser } from '../interfaces/auth-user.interface';
import { PERMISSIONS } from '../../rbac/constants/permissions';
import { ROLES } from '../../rbac/constants/roles';

const ALL_PERMISSIONS = Object.values(PERMISSIONS) as string[];

export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  /**
   * Populated by `getMe()` from role-permission joins (and stamped to ALL
   * permissions for super-admins). Login responses leave it undefined — the
   * frontend refetches via `/auth/me` immediately after login anyway.
   */
  permissions?: string[];
}

export interface EmployeeProfile {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  status: UserStatus;
}

export interface LoginResult<T> {
  accessToken: string;
  refreshCookieValue: string;
  profile: T;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async adminLogin(dto: AdminLoginDto): Promise<LoginResult<AdminProfile>> {
    const admin = await this.prisma.admin.findUnique({ where: { email: dto.email } });

    // Combined check prevents user enumeration — same error for missing user and wrong password
    if (!admin || !(await bcrypt.compare(dto.password, admin.password))) {
      throw new UnauthorizedException({ messageKey: 'auth.invalid_credentials' });
    }

    if (admin.status !== UserStatus.Active) {
      throw new ForbiddenException({ messageKey: 'auth.account_suspended' });
    }

    const accessToken = this.tokenService.generateAccessToken(admin.id, 'admin');
    const pair = this.tokenService.generateRefreshTokenPair();
    await this.tokenService.storeRefreshToken(admin.id, 'admin', pair);

    return {
      accessToken,
      refreshCookieValue: `${pair.selector}.${pair.rawToken}`,
      profile: { id: admin.id, name: admin.name, email: admin.email, status: admin.status },
    };
  }

  async employeeLogin(dto: EmployeeLoginDto): Promise<LoginResult<EmployeeProfile>> {
    const employee = await this.prisma.employee.findUnique({ where: { email: dto.email } });

    // Combined check prevents user enumeration
    if (!employee || !(await bcrypt.compare(dto.password, employee.password))) {
      throw new UnauthorizedException({ messageKey: 'auth.invalid_credentials' });
    }

    if (employee.status !== UserStatus.Active) {
      throw new ForbiddenException({ messageKey: 'auth.account_suspended' });
    }

    const accessToken = this.tokenService.generateAccessToken(employee.id, 'employee');
    const pair = this.tokenService.generateRefreshTokenPair();
    await this.tokenService.storeRefreshToken(employee.id, 'employee', pair);

    return {
      accessToken,
      refreshCookieValue: `${pair.selector}.${pair.rawToken}`,
      profile: {
        id: employee.id,
        employeeId: employee.employeeId,
        name: employee.name,
        email: employee.email,
        status: employee.status as unknown as UserStatus,
      },
    };
  }

  async getMe(user: AuthUser): Promise<AdminProfile | EmployeeProfile> {
    if (user.type === 'admin') {
      const admin = await this.prisma.admin.findUnique({
        where: { id: user.id },
        include: {
          adminRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: { include: { permission: true } },
                },
              },
            },
          },
        },
      });
      // Split checks: deleted user is 401, suspended user is 403
      if (!admin) throw new UnauthorizedException({ messageKey: 'common.unauthorized' });
      if (admin.status !== UserStatus.Active) throw new ForbiddenException({ messageKey: 'auth.account_suspended' });

      const roleNames = admin.adminRoles.map((ar) => ar.role.name);
      // Super admins receive every permission key — the guard bypass is the
      // authority, but the frontend reads this array to gate UI.
      const permissions = roleNames.includes(ROLES.SUPER_ADMIN)
        ? ALL_PERMISSIONS
        : [
            ...new Set(
              admin.adminRoles.flatMap((ar) =>
                ar.role.rolePermissions.map((rp) => rp.permission.key),
              ),
            ),
          ];

      return {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        status: admin.status,
        permissions,
      };
    }

    const employee = await this.prisma.employee.findUnique({ where: { id: user.id } });
    if (!employee) throw new UnauthorizedException({ messageKey: 'common.unauthorized' });
    if (employee.status !== 'active') throw new ForbiddenException({ messageKey: 'auth.account_suspended' });
    return {
      id: employee.id,
      employeeId: employee.employeeId,
      name: employee.name,
      email: employee.email,
      status: employee.status as unknown as UserStatus,
    };
  }

  async listAdmins(): Promise<Array<{ id: string; name: string; email: string }>> {
    return this.prisma.admin.findMany({
      where: { status: 'active' },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
  }
}
