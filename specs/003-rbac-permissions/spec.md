# M03 — RBAC & Permissions

**Status:** `not-started`
**Layer:** backend
**Depends on:** M02
**Required by:** M04, M05, M08, M14, and all modules with protected endpoints

---

## Clarifications

### Session 2026-04-14

- Q: Which caching strategy should `RbacService` use for permission results? → A: Request-scoped `Map` on `req` — cache within the single request lifecycle only (no external cache manager, no cross-request stale data risk).
- Q: Guard placement — `rbac/guards/` (spec) vs `common/guards/` (CLAUDE.md)? → A: `rbac/guards/` wins. Guards are exported from `RbacModule`. `CommonModule` stays thin (interceptors, filters only — no DB-dependent logic).
- Q: Should `RbacModule` be `@Global()` or require explicit imports in each feature module? → A: `@Global()` — registered once in `AppModule`. RBAC is foundational infrastructure needed by all feature modules, same pattern as `ConfigModule`/`PrismaModule`.
- Q: Should M03 create `AdminGuard` and `EmployeeGuard`? → A: Yes — they live in `common/guards/` and are registered in `CommonModule`. M04 needs them immediately and M03 is the right place to establish the full guard stack.
- Q: Should `seed.ts` call `SeedService` (NestJS injectable) or use plain Prisma calls? → A: Plain Prisma calls added directly to `prisma/seed.ts`. Consistent with existing pattern, no NestJS bootstrap needed. `SeedService` still exists as an injectable for future programmatic use.
- Q: Guards pseudocode uses `user.sub` — should it be `user.id`? → A: Yes. M02's `JwtStrategy.validate()` maps `sub` → `id`, so `req.user` is `AuthUser = { id, type }`. Guards must use `user.id`.

---

## Spec Summary

Custom role-based access control system built from scratch using Prisma and NestJS guards. This is NOT Spatie Permission -- that was Laravel-only. The system uses five custom tables (`roles`, `permissions`, `role_permissions`, `admin_roles`, `employee_roles`) with NestJS decorators and guards to enforce access. Six default roles and 59 permissions are seeded on fresh deployment. This module exposes no API endpoints -- it is pure infrastructure consumed by guards, decorators, and the seed service.

---

## Scope

### In scope

- Prisma models: `roles`, `permissions`, `role_permissions`, `admin_roles`, `employee_roles`
- `RbacModule` with `RbacService` for permission checking logic
- `RolesGuard` -- reads `@Roles()` decorator metadata, checks user's assigned roles
- `PermissionsGuard` -- reads `@Permissions()` decorator metadata, checks user's permissions via role_permissions join
- `@Roles('hr_manager', 'hr_staff')` decorator -- set required roles on a controller or handler
- `@Permissions('employees.create')` decorator -- set required permissions on a controller or handler
- `SeedService` -- creates default roles, permissions, and role-permission mappings on fresh deployment
- Permission constants enum/object for type-safe permission keys
- Role constants enum/object for type-safe role names
- Seed command (`pnpm db:seed` triggers role/permission seeding)

### Out of scope

- Role management API endpoints (CRUD for roles -- future module if needed)
- Custom role creation by end users at runtime
- UI for role assignment (handled by M04 employee/admin CRUD)
- Row-level security (department/team scoping is handled by individual modules, not RBAC)
- Super admin concept (this is PaaS -- each deployment has its own admin users with roles)

---

## Database Tables

### `roles` (OWNED by this module)

| Column       | Type       | Constraints                     |
|-------------|-----------|--------------------------------|
| `id`        | `UUID`    | PK, default `uuid()`           |
| `name`      | `String`  | unique, e.g. `hr_manager`      |
| `display_name` | `String` | human-readable, e.g. `HR Manager` |
| `description` | `String?` | optional description           |
| `target`    | `String`  | `'admin'` or `'employee'`      |
| `is_system` | `Boolean` | default `true`, system roles cannot be deleted |
| `created_at`| `DateTime`| default `now()`                 |
| `updated_at`| `DateTime`| auto-updated                    |

### `permissions` (OWNED by this module)

| Column       | Type       | Constraints                     |
|-------------|-----------|--------------------------------|
| `id`        | `UUID`    | PK, default `uuid()`           |
| `key`       | `String`  | unique, e.g. `employees.create` |
| `display_name` | `String` | human-readable                 |
| `group`     | `String`  | grouping key, e.g. `employees`  |
| `created_at`| `DateTime`| default `now()`                 |
| `updated_at`| `DateTime`| auto-updated                    |

### `role_permissions` (OWNED by this module)

| Column          | Type   | Constraints                           |
|----------------|--------|--------------------------------------|
| `id`           | `UUID` | PK, default `uuid()`                 |
| `role_id`      | `UUID` | FK to roles.id, ON DELETE CASCADE     |
| `permission_id`| `UUID` | FK to permissions.id, ON DELETE CASCADE|
| `created_at`   | `DateTime` | default `now()`                  |

Unique constraint on `(role_id, permission_id)`.

### `admin_roles` (OWNED by this module)

| Column     | Type   | Constraints                          |
|-----------|--------|-------------------------------------|
| `id`      | `UUID` | PK, default `uuid()`                |
| `admin_id`| `UUID` | FK to admins.id, ON DELETE CASCADE   |
| `role_id` | `UUID` | FK to roles.id, ON DELETE CASCADE    |
| `created_at` | `DateTime` | default `now()`               |

Unique constraint on `(admin_id, role_id)`.

### `employee_roles` (OWNED by this module)

| Column        | Type   | Constraints                             |
|--------------|--------|-----------------------------------------|
| `id`         | `UUID` | PK, default `uuid()`                    |
| `employee_id`| `UUID` | FK to employees.id, ON DELETE CASCADE    |
| `role_id`    | `UUID` | FK to roles.id, ON DELETE CASCADE        |
| `created_at` | `DateTime` | default `now()`                     |

Unique constraint on `(employee_id, role_id)`.

---

## Prisma Schema (this module's additions)

```prisma
model Role {
  id          String   @id @db.Uuid
  name        String   @unique
  displayName String   @map("display_name")
  description String?
  target      String   // 'admin' | 'employee'
  isSystem    Boolean  @default(true) @map("is_system")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  rolePermissions RolePermission[]
  adminRoles      AdminRole[]
  employeeRoles   EmployeeRole[]

  @@map("roles")
}

model Permission {
  id          String   @id @db.Uuid
  key         String   @unique
  displayName String   @map("display_name")
  group       String
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  rolePermissions RolePermission[]

  @@map("permissions")
}

model RolePermission {
  id           String   @id @db.Uuid
  roleId       String   @map("role_id") @db.Uuid
  permissionId String   @map("permission_id") @db.Uuid
  createdAt    DateTime @default(now()) @map("created_at")

  role       Role       @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permission Permission @relation(fields: [permissionId], references: [id], onDelete: Cascade)

  @@unique([roleId, permissionId])
  @@map("role_permissions")
}

model AdminRole {
  id        String   @id @db.Uuid
  adminId   String   @map("admin_id") @db.Uuid
  roleId    String   @map("role_id") @db.Uuid
  createdAt DateTime @default(now()) @map("created_at")

  admin Admin @relation(fields: [adminId], references: [id], onDelete: Cascade)
  role  Role  @relation(fields: [roleId], references: [id], onDelete: Cascade)

  @@unique([adminId, roleId])
  @@map("admin_roles")
}

model EmployeeRole {
  id         String   @id @db.Uuid
  employeeId String   @map("employee_id") @db.Uuid
  roleId     String   @map("role_id") @db.Uuid
  createdAt  DateTime @default(now()) @map("created_at")

  employee Employee @relation(fields: [employeeId], references: [id], onDelete: Cascade)
  role     Role     @relation(fields: [roleId], references: [id], onDelete: Cascade)

  @@unique([employeeId, roleId])
  @@map("employee_roles")
}
```

---

## Default Roles

| Role Slug            | Display Name        | Target     | Description                                    |
|---------------------|--------------------|-----------|-------------------------------------------------|
| `hr_manager`        | HR Manager         | `admin`   | Full access to all HR admin permissions          |
| `hr_staff`          | HR Staff           | `admin`   | Day-to-day HR operations (no settings/roles)     |
| `recruiter`         | Recruiter          | `admin`   | Recruitment module only                          |
| `department_manager`| Department Manager | `employee` | View own department, approve own dept requests   |
| `team_lead`         | Team Lead          | `employee` | View own team, approve own team requests         |
| `employee`          | Employee           | `employee` | Self-service only (portal access)                |

---

## Permission Keys (~37 permissions)

### Grouped by module

```typescript
// apps/api/src/rbac/constants/permissions.ts

export const PERMISSIONS = {
  // Employees (5)
  EMPLOYEES_VIEW:    'employees.view',
  EMPLOYEES_CREATE:  'employees.create',
  EMPLOYEES_UPDATE:  'employees.update',
  EMPLOYEES_DELETE:  'employees.delete',
  EMPLOYEES_IMPORT:  'employees.import',

  // Departments (4)
  DEPARTMENTS_VIEW:   'departments.view',
  DEPARTMENTS_CREATE: 'departments.create',
  DEPARTMENTS_UPDATE: 'departments.update',
  DEPARTMENTS_DELETE: 'departments.delete',

  // Positions (4)
  POSITIONS_VIEW:   'positions.view',
  POSITIONS_CREATE: 'positions.create',
  POSITIONS_UPDATE: 'positions.update',
  POSITIONS_DELETE: 'positions.delete',

  // Attendance (4)
  ATTENDANCE_VIEW:         'attendance.view',
  ATTENDANCE_CREATE:       'attendance.create',
  ATTENDANCE_UPDATE:       'attendance.update',
  ATTENDANCE_VIEW_REPORTS: 'attendance.view-reports',

  // Leave (4)
  LEAVE_VIEW:         'leave.view',
  LEAVE_APPROVE:      'leave.approve',
  LEAVE_REJECT:       'leave.reject',
  LEAVE_MANAGE_TYPES: 'leave.manage-types',

  // Work Plans (5)
  WORK_PLANS_VIEW:   'work-plans.view',
  WORK_PLANS_CREATE: 'work-plans.create',
  WORK_PLANS_UPDATE: 'work-plans.update',
  WORK_PLANS_DELETE: 'work-plans.delete',
  WORK_PLANS_ASSIGN: 'work-plans.assign',

  // Holidays (4)
  HOLIDAYS_VIEW:   'holidays.view',
  HOLIDAYS_CREATE: 'holidays.create',
  HOLIDAYS_UPDATE: 'holidays.update',
  HOLIDAYS_DELETE: 'holidays.delete',

  // Recruitment (5)
  RECRUITMENT_VIEW:            'recruitment.view',
  RECRUITMENT_CREATE:          'recruitment.create',
  RECRUITMENT_UPDATE:          'recruitment.update',
  RECRUITMENT_DELETE:          'recruitment.delete',
  RECRUITMENT_MANAGE_PIPELINE: 'recruitment.manage-pipeline',

  // Assets (5)
  ASSETS_VIEW:   'assets.view',
  ASSETS_CREATE: 'assets.create',
  ASSETS_UPDATE: 'assets.update',
  ASSETS_DELETE: 'assets.delete',
  ASSETS_ASSIGN: 'assets.assign',

  // Documents (4)
  DOCUMENTS_VIEW:   'documents.view',
  DOCUMENTS_CREATE: 'documents.create',
  DOCUMENTS_UPDATE: 'documents.update',
  DOCUMENTS_DELETE: 'documents.delete',

  // Medical Records (4)
  MEDICAL_RECORDS_VIEW:   'medical-records.view',
  MEDICAL_RECORDS_CREATE: 'medical-records.create',
  MEDICAL_RECORDS_UPDATE: 'medical-records.update',
  MEDICAL_RECORDS_DELETE: 'medical-records.delete',

  // Notifications (3)
  NOTIFICATIONS_VIEW:   'notifications.view',
  NOTIFICATIONS_SEND:   'notifications.send',
  NOTIFICATIONS_MANAGE: 'notifications.manage',

  // Settings (2)
  SETTINGS_VIEW:   'settings.view',
  SETTINGS_UPDATE: 'settings.update',

  // Reports (2)
  REPORTS_VIEW:   'reports.view',
  REPORTS_EXPORT: 'reports.export',

  // Roles (4)
  ROLES_VIEW:   'roles.view',
  ROLES_CREATE: 'roles.create',
  ROLES_UPDATE: 'roles.update',
  ROLES_DELETE: 'roles.delete',
} as const;

export type PermissionKey = typeof PERMISSIONS[keyof typeof PERMISSIONS];
```

**Total: 59 permission keys** organized in 15 groups.

---

## Default Role-Permission Mapping

| Permission Group     | HR Manager | HR Staff                          | Recruiter | Dept Manager         | Team Lead            | Employee |
|---------------------|------------|----------------------------------|-----------|---------------------|---------------------|----------|
| `employees.*`       | ALL        | view, create, update              | --        | view (own dept)     | view (own team)     | --       |
| `departments.*`     | ALL        | view                              | --        | view                | view                | --       |
| `positions.*`       | ALL        | view                              | --        | view                | view                | --       |
| `attendance.*`      | ALL        | view, create, update              | --        | view (own dept)     | view (own team)     | --       |
| `leave.*`           | ALL        | view, approve, reject             | --        | view, approve (dept)| view, approve (team)| --       |
| `work-plans.*`      | ALL        | view                              | --        | view                | view                | --       |
| `holidays.*`        | ALL        | view                              | --        | view                | view                | --       |
| `recruitment.*`     | ALL        | view                              | ALL       | --                  | --                  | --       |
| `assets.*`          | ALL        | view, create, update, assign      | --        | view                | view                | --       |
| `documents.*`       | ALL        | view, create, update              | --        | view                | view                | --       |
| `medical-records.*` | ALL        | view, create, update              | --        | --                  | --                  | --       |
| `notifications.*`   | ALL        | view                              | --        | view                | view                | --       |
| `settings.*`        | ALL        | --                                | --        | --                  | --                  | --       |
| `reports.*`         | ALL        | view                              | --        | view (own dept)     | --                  | --       |
| `roles.*`           | ALL        | --                                | --        | --                  | --                  | --       |

**Note on "own dept" / "own team":** The RBAC system grants the permission key (e.g., `employees.view`). Row-level filtering (only own department or team) is enforced by the individual module's service layer, not by the RBAC guard. The guard only checks "does this user have the permission key?"

---

## NestJS Module Structure

```
apps/api/src/rbac/
├── rbac.module.ts
├── services/
│   ├── rbac.service.ts              # permission checking logic
│   └── seed.service.ts              # seeds roles + permissions + mappings
├── guards/
│   ├── roles.guard.ts               # checks @Roles() decorator
│   └── permissions.guard.ts         # checks @Permissions() decorator
├── decorators/
│   ├── roles.decorator.ts           # @Roles('hr_manager', 'hr_staff')
│   └── permissions.decorator.ts     # @Permissions('employees.create')
├── constants/
│   ├── permissions.ts               # PERMISSIONS constant object
│   └── roles.ts                     # ROLES constant object + default mappings
├── interfaces/
│   └── rbac.interface.ts            # UserWithRoles, RoleWithPermissions
└── prisma/
    └── seed-data.ts                 # default roles, permissions, and mapping arrays
```

---

## Guard Implementation Details

### `RolesGuard`

```typescript
// Pseudocode
@Injectable()
export class RolesGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY, [context.getHandler(), context.getClass()]
    );
    if (!requiredRoles) return true; // no @Roles() = no restriction

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser; // { id, type } — NOT { sub, type }
    const userRoles = await this.rbacService.getUserRoles(req, user.id, user.type);
    if (!requiredRoles.some(role => userRoles.includes(role))) {
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
```

### `PermissionsGuard`

```typescript
// Pseudocode
@Injectable()
export class PermissionsGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY, [context.getHandler(), context.getClass()]
    );
    if (!requiredPermissions) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser; // { id, type } — NOT { sub, type }
    const userPermissions = await this.rbacService.getUserPermissions(req, user.id, user.type);
    if (!requiredPermissions.every(perm => userPermissions.includes(perm))) {
      throw new ForbiddenException('Insufficient permissions');
    }
    return true;
  }
}
```

**Key difference:** `@Roles()` uses OR logic (user needs ANY of the listed roles). `@Permissions()` uses AND logic (user needs ALL of the listed permissions).

### `RbacService`

```typescript
// Key methods
class RbacService {
  // Get all role names for a user — req is passed for request-scoped caching (see Implementation Notes)
  getUserRoles(req: Request, userId: string, userType: 'admin' | 'employee'): Promise<string[]>;

  // Get all permission keys for a user (via their roles) — req is passed for request-scoped caching
  getUserPermissions(req: Request, userId: string, userType: 'admin' | 'employee'): Promise<string[]>;

  // Check if user has a specific permission
  hasPermission(req: Request, userId: string, userType: string, permissionKey: string): Promise<boolean>;

  // Assign a role to a user
  assignRole(userId: string, userType: string, roleName: string): Promise<void>;

  // Remove a role from a user
  removeRole(userId: string, userType: string, roleName: string): Promise<void>;
}
```

Permission queries join through `admin_roles` (or `employee_roles`) -> `role_permissions` -> `permissions` to resolve all permission keys for a user. Results should be cached in-memory per request (or via a short TTL cache) to avoid repeated DB hits within a single request lifecycle.

---

## Seed Service

The `SeedService` is a NestJS `@Injectable()` available for programmatic use. The actual CLI entry point (`pnpm db:seed` → `prisma/seed.ts`) uses plain `PrismaClient` calls directly — no NestJS bootstrap required. Both the injectable and the CLI script implement the same idempotent logic:

1. All 59 permissions (idempotent -- `upsert` by `key`)
2. All 6 default roles (idempotent -- `upsert` by `name`)
3. Role-permission mappings per the default mapping table (idempotent -- `createMany` with `skipDuplicates: true`)

The seed is idempotent: running it multiple times does not create duplicates.

```typescript
class SeedService {
  async seedAll(): Promise<void> {
    await this.seedPermissions();
    await this.seedRoles();
    await this.seedRolePermissions();
  }
}
```

---

## Usage Examples

### Protecting a controller method with roles

> `JwtAuthGuard` is registered as `APP_GUARD` in `app.module.ts` and runs on every route automatically — it must **not** be listed in `@UseGuards()`. Use `@Public()` to opt out on a specific route.

```typescript
@Controller('admin/employees')
@UseGuards(AdminGuard, RolesGuard)
@Roles('hr_manager', 'hr_staff')
export class EmployeeController {
  @Post()
  @UseGuards(PermissionsGuard)
  @Permissions(PERMISSIONS.EMPLOYEES_CREATE)
  create(@Body() dto: CreateEmployeeDto) { ... }
}
```

### Protecting an entire controller

```typescript
@Controller('admin/settings')
@UseGuards(AdminGuard, PermissionsGuard)
export class SettingController {
  @Get()
  @Permissions(PERMISSIONS.SETTINGS_VIEW)
  getAll() { ... }

  @Patch()
  @Permissions(PERMISSIONS.SETTINGS_UPDATE)
  bulkUpdate(@Body(new ZodValidationPipe(UpdateSettingsSchema)) dto) { ... }
}
```

---

## API Endpoints

No API endpoints in this module. RBAC is infrastructure only.

Future modules may add role management endpoints:
- `GET /api/v1/admin/roles` -- list all roles
- `POST /api/v1/admin/roles` -- create custom role
- `PUT /api/v1/admin/roles/:id` -- update role permissions
- `DELETE /api/v1/admin/roles/:id` -- delete non-system role

---

## Old Code Reference

The legacy RBAC lives in:
- `old-code/filament-hrm/config/permission.php` -- Spatie Permission config with `teams => true`
- `old-code/filament-hrm/database/migrations/2025_04_06_141553_create_permission_tables.php` -- Spatie's migration
- `old-code/filament-hrm/app/Models/Admin.php` -- uses `HasRoles` trait

Key differences from old code:
- Old: Spatie Permission package with `teams` feature, `tenant_id` as team foreign key
- New: Custom tables, no third-party package, no multi-tenancy scoping
- Old: permissions scoped per tenant (same permission created per tenant)
- New: permissions are global (single deployment), roles are global
- Old: `model_has_roles` polymorphic table
- New: separate `admin_roles` and `employee_roles` tables (explicit, no polymorphism)

---

## Acceptance Criteria

- [ ] Prisma migration creates `roles`, `permissions`, `role_permissions`, `admin_roles`, `employee_roles` tables
- [ ] All tables use UUID primary keys
- [ ] `role_permissions` has unique constraint on `(role_id, permission_id)`
- [ ] `admin_roles` has unique constraint on `(admin_id, role_id)`
- [ ] `employee_roles` has unique constraint on `(employee_id, role_id)`
- [ ] `PERMISSIONS` constant object contains all 59 permission keys
- [ ] `ROLES` constant object contains all 6 default role slugs
- [ ] `pnpm db:seed` creates all 59 permissions in the database
- [ ] `pnpm db:seed` creates all 6 default roles in the database
- [ ] `pnpm db:seed` creates correct role-permission mappings per the default mapping table
- [ ] Running `pnpm db:seed` twice does not create duplicate records (idempotent)
- [ ] `HR Manager` role has ALL 59 permissions assigned
- [ ] `HR Staff` role has the correct subset of permissions (no settings, no roles)
- [ ] `Recruiter` role has only `recruitment.*` permissions
- [ ] `Department Manager` role has view permissions for employees, departments, positions, attendance, leave, holidays, work-plans, assets, documents, notifications, reports
- [ ] `Team Lead` role has similar view permissions as Department Manager
- [ ] `Employee` role has no permissions (portal access is handled separately)
- [ ] `@Roles('hr_manager')` decorator on a handler restricts access to users with that role
- [ ] `@Permissions('employees.create')` decorator restricts access to users with that permission
- [ ] `RolesGuard` returns 403 when user lacks the required role
- [ ] `PermissionsGuard` returns 403 when user lacks the required permission
- [ ] Guards correctly query through `admin_roles` for admin users and `employee_roles` for employee users
- [ ] `RbacService.getUserPermissions()` returns the correct permission keys for a user
- [ ] `RbacService.assignRole()` assigns a role to a user
- [ ] `RbacService.removeRole()` removes a role from a user
- [ ] `@Roles()` uses OR logic (any listed role grants access)
- [ ] `@Permissions()` uses AND logic (all listed permissions required)
- [ ] Handlers without `@Roles()` or `@Permissions()` decorators are not restricted by RBAC guards
- [ ] `isSystem` flag on default roles is `true` (system roles protected from deletion)
- [ ] Permission `group` field correctly categorizes permissions (e.g., all `employees.*` have group `employees`)
- [ ] `RbacModule` exports `RbacService`, `RolesGuard`, `PermissionsGuard` for use by other modules

---

## Implementation Notes

- Both guards must be applied AFTER `JwtAuthGuard` since they need `request.user` to be populated.
- **`updatedAt` exception**: Join tables (`role_permissions`, `admin_roles`, `employee_roles`) intentionally omit `updated_at`. They are immutable records — role changes are implemented via delete + create, never update. This is a documented exception to the CLAUDE.md timestamp convention.
- The `@Roles()` decorator uses `SetMetadata` from `@nestjs/common` with a custom key.
- Permission checking should be efficient: a single query joining through roles to permissions, not N+1 queries.
- Cache permission results per request using a `Map` stored directly on the `request` object (keyed by `userId:userType`). This avoids repeated DB queries when multiple guards check permissions on the same request, with no stale data risk since the cache is discarded after the request completes. No external cache manager required.
- The seed service must handle the initial empty state gracefully (no admins/employees exist yet when seeding roles).
- Guards should fail with `ForbiddenException` (403), not `UnauthorizedException` (401). Auth is already verified by `JwtAuthGuard`.

---

## Log

| Date | Event | Notes |
|------|-------|-------|
