# Data Model: M03 — RBAC & Permissions

---

## Overview

5 new tables owned by this module. 2 existing tables (`admins`, `employees`) gain back-relations only — no column changes.

> **`updatedAt` exception**: Join tables (`role_permissions`, `admin_roles`, `employee_roles`) intentionally omit `updated_at`. They are immutable records — role/permission changes use delete + create, never update. This is a documented exception to the CLAUDE.md timestamp convention.

```
roles ──────────────── role_permissions ──────────────── permissions
  │                                                           
  ├── admin_roles ──── admins (FK only, no new columns)
  └── employee_roles ── employees (FK only, no new columns)
```

---

## Models

### `Role` → `roles`

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID, id injected by IdGeneratorService |
| `name` | `String` | `name` | Unique (e.g. `hr_manager`) |
| `displayName` | `String` | `display_name` | Human-readable label |
| `description` | `String?` | `description` | Optional |
| `target` | `String` | `target` | `'admin'` or `'employee'` |
| `isSystem` | `Boolean` | `is_system` | Default `true` — system roles cannot be deleted |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |
| `updatedAt` | `DateTime` | `updated_at` | `@updatedAt` |

**Relations**:
- `rolePermissions RolePermission[]`
- `adminRoles AdminRole[]`
- `employeeRoles EmployeeRole[]`

---

### `Permission` → `permissions`

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `key` | `String` | `key` | Unique (e.g. `employees.create`) |
| `displayName` | `String` | `display_name` | Human-readable label |
| `group` | `String` | `group` | Grouping key (e.g. `employees`) |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |
| `updatedAt` | `DateTime` | `updated_at` | `@updatedAt` |

**Relations**:
- `rolePermissions RolePermission[]`

---

### `RolePermission` → `role_permissions`

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `roleId` | `String` | `role_id` | FK → `roles.id`, CASCADE DELETE |
| `permissionId` | `String` | `permission_id` | FK → `permissions.id`, CASCADE DELETE |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |

**Unique constraint**: `@@unique([roleId, permissionId])`

**Relations**:
- `role Role`
- `permission Permission`

---

### `AdminRole` → `admin_roles`

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `adminId` | `String` | `admin_id` | FK → `admins.id`, CASCADE DELETE |
| `roleId` | `String` | `role_id` | FK → `roles.id`, CASCADE DELETE |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |

**Unique constraint**: `@@unique([adminId, roleId])`

**Relations**:
- `admin Admin`
- `role Role`

---

### `EmployeeRole` → `employee_roles`

| Field | Prisma Type | DB Column | Constraints |
|-------|------------|-----------|-------------|
| `id` | `String` | `id` | PK, UUID |
| `employeeId` | `String` | `employee_id` | FK → `employees.id`, CASCADE DELETE |
| `roleId` | `String` | `role_id` | FK → `roles.id`, CASCADE DELETE |
| `createdAt` | `DateTime` | `created_at` | `@default(now())` |

**Unique constraint**: `@@unique([employeeId, roleId])`

**Relations**:
- `employee Employee`
- `role Role`

---

## Changes to Existing Models

### `Admin` (stub from M02) — back-relations only

```prisma
// Add to existing Admin model:
adminRoles AdminRole[]
```

### `Employee` (stub from M02) — back-relations only

```prisma
// Add to existing Employee model:
employeeRoles EmployeeRole[]
```

No new columns on either table. Migration is additive.

---

## Default Seed Data

### Roles (6)

| `name` | `displayName` | `target` | `isSystem` |
|--------|--------------|----------|-----------|
| `hr_manager` | HR Manager | `admin` | `true` |
| `hr_staff` | HR Staff | `admin` | `true` |
| `recruiter` | Recruiter | `admin` | `true` |
| `department_manager` | Department Manager | `employee` | `true` |
| `team_lead` | Team Lead | `employee` | `true` |
| `employee` | Employee | `employee` | `true` |

### Permissions (59)

Grouped by module:

| Group | Keys |
|-------|------|
| `employees` | `employees.view`, `employees.create`, `employees.update`, `employees.delete`, `employees.import` |
| `departments` | `departments.view`, `departments.create`, `departments.update`, `departments.delete` |
| `positions` | `positions.view`, `positions.create`, `positions.update`, `positions.delete` |
| `attendance` | `attendance.view`, `attendance.create`, `attendance.update`, `attendance.view-reports` |
| `leave` | `leave.view`, `leave.approve`, `leave.reject`, `leave.manage-types` |
| `work-plans` | `work-plans.view`, `work-plans.create`, `work-plans.update`, `work-plans.delete`, `work-plans.assign` |
| `holidays` | `holidays.view`, `holidays.create`, `holidays.update`, `holidays.delete` |
| `recruitment` | `recruitment.view`, `recruitment.create`, `recruitment.update`, `recruitment.delete`, `recruitment.manage-pipeline` |
| `assets` | `assets.view`, `assets.create`, `assets.update`, `assets.delete`, `assets.assign` |
| `documents` | `documents.view`, `documents.create`, `documents.update`, `documents.delete` |
| `medical-records` | `medical-records.view`, `medical-records.create`, `medical-records.update`, `medical-records.delete` |
| `notifications` | `notifications.view`, `notifications.send`, `notifications.manage` |
| `settings` | `settings.view`, `settings.update` |
| `reports` | `reports.view`, `reports.export` |
| `roles` | `roles.view`, `roles.create`, `roles.update`, `roles.delete` |

### Default Role-Permission Assignments

| Role | Permissions |
|------|------------|
| `hr_manager` | ALL 59 permissions |
| `hr_staff` | `employees.view/create/update`, `departments.view`, `positions.view`, `attendance.view/create/update`, `leave.view/approve/reject`, `work-plans.view`, `holidays.view`, `recruitment.view`, `assets.view/create/update/assign`, `documents.view/create/update`, `medical-records.view/create/update`, `notifications.view`, `reports.view` |
| `recruiter` | `recruitment.view/create/update/delete/manage-pipeline` |
| `department_manager` | `employees.view`, `departments.view`, `positions.view`, `attendance.view`, `leave.view/approve`, `work-plans.view`, `holidays.view`, `assets.view`, `documents.view`, `notifications.view`, `reports.view` |
| `team_lead` | `employees.view`, `departments.view`, `positions.view`, `attendance.view`, `leave.view/approve`, `work-plans.view`, `holidays.view`, `assets.view`, `documents.view`, `notifications.view` |
| `employee` | (none — portal access handled separately) |

---

## Migration Notes

- Migration name: `add_rbac_tables`
- All foreign keys use `onDelete: Cascade` — deleting a role removes all its assignments and permission mappings
- No soft deletes on RBAC tables — role and permission records are system-managed
- `updatedAt` omitted from join tables (`RolePermission`, `AdminRole`, `EmployeeRole`) — they are immutable once created (delete + recreate pattern)
