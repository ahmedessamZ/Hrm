import { BadRequestException, ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from './services/rbac.service';
import { RolesGuard } from '../common/guards/roles.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { EmployeeGuard } from '../common/guards/employee.guard';

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeRequest(user: { id: string; type: 'admin' | 'employee' }): Record<string, unknown> {
  return { user };
}

function makeCtx(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler:   () => ({}),
    getClass:     () => ({}),
  } as unknown as ExecutionContext;
}

// ── RbacService ───────────────────────────────────────────────────────────────

describe('RbacService', () => {
  let service: RbacService;
  let prisma: {
    admin: { findUnique: jest.Mock };
    employee: { findUnique: jest.Mock };
    role: { findUnique: jest.Mock };
    adminRole: { create: jest.Mock; deleteMany: jest.Mock };
    employeeRole: { create: jest.Mock; deleteMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      admin:        { findUnique: jest.fn() },
      employee:     { findUnique: jest.fn() },
      role:         { findUnique: jest.fn() },
      adminRole:    { create: jest.fn(), deleteMany: jest.fn() },
      employeeRole: { create: jest.fn(), deleteMany: jest.fn() },
    };
    service = new RbacService(prisma as never, { generate: () => 'generated-id' } as never);
  });

  describe('getUserRoles', () => {
    it('returns role names for an admin user', async () => {
      prisma.admin.findUnique.mockResolvedValue({
        adminRoles: [
          { role: { name: 'hr_manager' } },
          { role: { name: 'hr_staff' } },
        ],
      });

      const req = makeRequest({ id: 'admin-1', type: 'admin' });
      const roles = await service.getUserRoles(req as never, 'admin-1', 'admin');

      expect(roles).toEqual(['hr_manager', 'hr_staff']);
      expect(prisma.admin.findUnique).toHaveBeenCalledTimes(1);
    });

    it('returns role names for an employee user', async () => {
      prisma.employee.findUnique.mockResolvedValue({
        employeeRoles: [{ role: { name: 'employee' } }],
      });

      const req = makeRequest({ id: 'emp-1', type: 'employee' });
      const roles = await service.getUserRoles(req as never, 'emp-1', 'employee');

      expect(roles).toEqual(['employee']);
      expect(prisma.employee.findUnique).toHaveBeenCalledTimes(1);
    });

    it('returns cached result on second call without querying DB', async () => {
      prisma.admin.findUnique.mockResolvedValue({
        adminRoles: [{ role: { name: 'hr_manager' } }],
      });

      const req = makeRequest({ id: 'admin-1', type: 'admin' });
      await service.getUserRoles(req as never, 'admin-1', 'admin');
      await service.getUserRoles(req as never, 'admin-1', 'admin');

      expect(prisma.admin.findUnique).toHaveBeenCalledTimes(1); // cached on 2nd call
    });

    it('returns empty array when user has no roles', async () => {
      prisma.admin.findUnique.mockResolvedValue({ adminRoles: [] });

      const req = makeRequest({ id: 'admin-2', type: 'admin' });
      const roles = await service.getUserRoles(req as never, 'admin-2', 'admin');

      expect(roles).toEqual([]);
    });
  });

  describe('getUserPermissions', () => {
    it('returns flattened permission keys for an admin user', async () => {
      prisma.admin.findUnique.mockResolvedValue({
        adminRoles: [
          {
            role: {
              rolePermissions: [
                { permission: { key: 'employees.view' } },
                { permission: { key: 'employees.create' } },
              ],
            },
          },
        ],
      });

      const req = makeRequest({ id: 'admin-1', type: 'admin' });
      const perms = await service.getUserPermissions(req as never, 'admin-1', 'admin');

      expect(perms).toContain('employees.view');
      expect(perms).toContain('employees.create');
    });

    it('returns flattened permission keys for an employee user', async () => {
      prisma.employee.findUnique.mockResolvedValue({
        employeeRoles: [
          {
            role: {
              rolePermissions: [{ permission: { key: 'documents.view' } }],
            },
          },
        ],
      });

      const req = makeRequest({ id: 'emp-1', type: 'employee' });
      const perms = await service.getUserPermissions(req as never, 'emp-1', 'employee');

      expect(perms).toContain('documents.view');
    });

    it('deduplicates permissions across multiple roles', async () => {
      prisma.admin.findUnique.mockResolvedValue({
        adminRoles: [
          { role: { rolePermissions: [{ permission: { key: 'employees.view' } }] } },
          { role: { rolePermissions: [{ permission: { key: 'employees.view' } }] } },
        ],
      });

      const req = makeRequest({ id: 'admin-1', type: 'admin' });
      const perms = await service.getUserPermissions(req as never, 'admin-1', 'admin');

      expect(perms.filter((p) => p === 'employees.view')).toHaveLength(1);
    });
  });

  describe('hasPermission', () => {
    it('returns true when user has the permission', async () => {
      prisma.admin.findUnique.mockResolvedValue({
        adminRoles: [
          { role: { rolePermissions: [{ permission: { key: 'employees.view' } }] } },
        ],
      });

      const req = makeRequest({ id: 'admin-1', type: 'admin' });
      const result = await service.hasPermission(req as never, 'admin-1', 'admin', 'employees.view');

      expect(result).toBe(true);
    });

    it('returns false when user lacks the permission', async () => {
      prisma.admin.findUnique.mockResolvedValue({ adminRoles: [] });

      const req = makeRequest({ id: 'admin-1', type: 'admin' });
      const result = await service.hasPermission(req as never, 'admin-1', 'admin', 'employees.delete');

      expect(result).toBe(false);
    });
  });

  describe('assignRole', () => {
    it('creates an adminRole record for an admin user', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 'role-1', name: 'hr_manager', target: 'admin' });
      prisma.adminRole.create.mockResolvedValue({});

      await service.assignRole('admin-1', 'admin', 'hr_manager');

      expect(prisma.adminRole.create).toHaveBeenCalledWith({
        data: { id: 'generated-id', adminId: 'admin-1', roleId: 'role-1' },
      });
    });

    it('creates an employeeRole record for an employee user', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 'role-2', name: 'employee', target: 'employee' });
      prisma.employeeRole.create.mockResolvedValue({});

      await service.assignRole('emp-1', 'employee', 'employee');

      expect(prisma.employeeRole.create).toHaveBeenCalledWith({
        data: { id: 'generated-id', employeeId: 'emp-1', roleId: 'role-2' },
      });
    });

    it('throws NotFoundException when role does not exist', async () => {
      prisma.role.findUnique.mockResolvedValue(null);

      await expect(service.assignRole('admin-1', 'admin', 'nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException when role target does not match user type', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 'role-3', name: 'employee', target: 'employee' });

      await expect(service.assignRole('admin-1', 'admin', 'employee')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('removeRole', () => {
    it('deletes the adminRole record for an admin user', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 'role-1', name: 'hr_manager', target: 'admin' });
      prisma.adminRole.deleteMany.mockResolvedValue({ count: 1 });

      await service.removeRole('admin-1', 'admin', 'hr_manager');

      expect(prisma.adminRole.deleteMany).toHaveBeenCalledWith({
        where: { adminId: 'admin-1', roleId: 'role-1' },
      });
    });

    it('deletes the employeeRole record for an employee user', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 'role-2', name: 'employee', target: 'employee' });
      prisma.employeeRole.deleteMany.mockResolvedValue({ count: 1 });

      await service.removeRole('emp-1', 'employee', 'employee');

      expect(prisma.employeeRole.deleteMany).toHaveBeenCalledWith({
        where: { employeeId: 'emp-1', roleId: 'role-2' },
      });
    });

    it('throws NotFoundException when role does not exist', async () => {
      prisma.role.findUnique.mockResolvedValue(null);

      await expect(service.removeRole('admin-1', 'admin', 'nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});

// ── RolesGuard ────────────────────────────────────────────────────────────────

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Reflector>;
  let rbacService: jest.Mocked<RbacService>;

  beforeEach(() => {
    reflector   = { getAllAndOverride: jest.fn() } as unknown as jest.Mocked<Reflector>;
    rbacService = { getUserRoles: jest.fn() } as unknown as jest.Mocked<RbacService>;
    guard       = new RolesGuard(reflector, rbacService);
  });

  function ctx(req: Record<string, unknown>, roles?: string[]): ExecutionContext {
    reflector.getAllAndOverride.mockReturnValue(roles);
    return {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler:   () => ({}),
      getClass:     () => ({}),
    } as unknown as ExecutionContext;
  }

  it('returns true when no @Roles() decorator is set', async () => {
    const req = makeRequest({ id: 'admin-1', type: 'admin' });
    const result = await guard.canActivate(ctx(req, undefined));
    expect(result).toBe(true);
    expect(rbacService.getUserRoles).not.toHaveBeenCalled();
  });

  it('returns true when user has one of the required roles (OR logic)', async () => {
    rbacService.getUserRoles.mockResolvedValue(['hr_staff', 'recruiter']);
    const req = makeRequest({ id: 'admin-1', type: 'admin' });

    const result = await guard.canActivate(ctx(req, ['hr_manager', 'hr_staff']));
    expect(result).toBe(true);
  });

  it('throws ForbiddenException when user has none of the required roles', async () => {
    rbacService.getUserRoles.mockResolvedValue(['recruiter']);
    const req = makeRequest({ id: 'admin-1', type: 'admin' });

    await expect(guard.canActivate(ctx(req, ['hr_manager', 'hr_staff']))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('returns true when user has super_admin role (satisfies any @Roles() requirement)', async () => {
    rbacService.getUserRoles.mockResolvedValue(['super_admin']);
    const req = makeRequest({ id: 'admin-1', type: 'admin' });

    const result = await guard.canActivate(ctx(req, ['hr_manager', 'hr_staff']));
    expect(result).toBe(true);
  });
});

// ── PermissionsGuard ──────────────────────────────────────────────────────────

describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let reflector: jest.Mocked<Reflector>;
  let rbacService: jest.Mocked<RbacService>;

  beforeEach(() => {
    reflector   = { getAllAndOverride: jest.fn() } as unknown as jest.Mocked<Reflector>;
    rbacService = {
      getUserPermissions: jest.fn(),
      getUserRoles:       jest.fn().mockResolvedValue([]),
    } as unknown as jest.Mocked<RbacService>;
    guard       = new PermissionsGuard(reflector, rbacService);
  });

  function ctx(req: Record<string, unknown>, perms?: string[]): ExecutionContext {
    reflector.getAllAndOverride.mockReturnValue(perms);
    return {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler:   () => ({}),
      getClass:     () => ({}),
    } as unknown as ExecutionContext;
  }

  it('returns true when no @Permissions() decorator is set', async () => {
    const req = makeRequest({ id: 'admin-1', type: 'admin' });
    const result = await guard.canActivate(ctx(req, undefined));
    expect(result).toBe(true);
    expect(rbacService.getUserPermissions).not.toHaveBeenCalled();
  });

  it('returns true when user has ALL required permissions (AND logic)', async () => {
    rbacService.getUserPermissions.mockResolvedValue(['employees.view', 'employees.create']);
    const req = makeRequest({ id: 'admin-1', type: 'admin' });

    const result = await guard.canActivate(ctx(req, ['employees.view', 'employees.create']));
    expect(result).toBe(true);
  });

  it('throws ForbiddenException when user is missing any required permission', async () => {
    rbacService.getUserPermissions.mockResolvedValue(['employees.view']);
    const req = makeRequest({ id: 'admin-1', type: 'admin' });

    await expect(
      guard.canActivate(ctx(req, ['employees.view', 'employees.create'])),
    ).rejects.toThrow(ForbiddenException);
  });

  it('bypasses the permission check entirely when user has super_admin role', async () => {
    rbacService.getUserRoles.mockResolvedValue(['super_admin']);
    const req = makeRequest({ id: 'admin-1', type: 'admin' });

    const result = await guard.canActivate(ctx(req, ['employees.view', 'employees.create']));
    expect(result).toBe(true);
    // super_admin should NOT trigger a permission lookup — the role check alone allows.
    expect(rbacService.getUserPermissions).not.toHaveBeenCalled();
  });
});

// ── AdminGuard ────────────────────────────────────────────────────────────────

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('returns true when user type is admin', () => {
    const req = makeRequest({ id: 'admin-1', type: 'admin' });
    expect(guard.canActivate(makeCtx(req))).toBe(true);
  });

  it('throws ForbiddenException when user type is employee', () => {
    const req = makeRequest({ id: 'emp-1', type: 'employee' });
    expect(() => guard.canActivate(makeCtx(req))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when req.user is undefined', () => {
    const req = { user: undefined } as Record<string, unknown>;
    expect(() => guard.canActivate(makeCtx(req))).toThrow(ForbiddenException);
  });
});

// ── EmployeeGuard ─────────────────────────────────────────────────────────────

describe('EmployeeGuard', () => {
  const guard = new EmployeeGuard();

  it('returns true when user type is employee', () => {
    const req = makeRequest({ id: 'emp-1', type: 'employee' });
    expect(guard.canActivate(makeCtx(req))).toBe(true);
  });

  it('throws ForbiddenException when user type is admin', () => {
    const req = makeRequest({ id: 'admin-1', type: 'admin' });
    expect(() => guard.canActivate(makeCtx(req))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when req.user is undefined', () => {
    const req = { user: undefined } as Record<string, unknown>;
    expect(() => guard.canActivate(makeCtx(req))).toThrow(ForbiddenException);
  });
});
