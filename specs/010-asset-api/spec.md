# M10 — Asset API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M04
**Required by:** M24, M31
**Plan gate:** all

---

## Spec

Asset management API covering the full asset lifecycle: registration, assignment to employees, condition tracking, repair status, and retirement. HR admins perform full CRUD plus assign/return operations with business rule enforcement. Employees view only their own assigned assets through the portal API. This is a PaaS module — no multi-tenancy, no feature flags.

---

## Clarifications

### Session 2026-04-22

- Q: What is the purpose of the `is_active` boolean field on the Asset model? → A: Soft-delete flag — DELETE sets `is_active = false` instead of hard-deleting (preserves row for audit/history).
- Q: How should concurrent assigns on the same asset be serialized? → A: Pessimistic lock — `SELECT ... FOR UPDATE` inside a Prisma transaction; second assign observes new status and returns 409.
- Q: Is `retired` terminal, or can an asset be recommissioned? → A: Reversible — `retired → available` is allowed via PATCH (to cover recommissioning and accidental-retirement correction). To move retired to any other state, admin must first transition to `available`.
- Q: Should `warranty_expires_at` auto-recalculate on PATCH? → A: Yes — if `purchase_date` or `warranty_months` changes, recalc using post-update values; an explicit `warranty_expires_at` in the same PATCH body overrides the auto-calc.
- Q: What generation strategy should `asset_id` use? → A: PostgreSQL `SEQUENCE` (`asset_id_seq`) with 6-digit zero-padded format (`AST000001`) — atomic, no race, supports up to 999,999 assets.
- Q: How are the 401/403 endpoint-level acceptance criteria tested within M10? → A: Guard-layer behavior (401 on missing JWT, 403 on wrong user type) is **deferred to M32** (Testing & Security) per Constitution Principle V. M10 ships service-level Jest unit tests covering every branching path (404/409/422, pagination math, status-transition rules, warranty recalc, soft-delete filters); controller-layer and HTTP e2e tests are out of scope for this module.

---

## Scope

### In scope
- Admin: paginated asset list with search, filters, and sorting
- Admin: create asset with all tracking fields
- Admin: view asset detail
- Admin: update asset
- Admin: soft-delete asset (sets `is_active = false`; only allowed if status is `available` or `retired`)
- Admin: assign asset to employee (status transition: `available` → `assigned`)
- Admin: return asset from employee (status transition: `assigned` → `available`)
- Admin: change asset status to `under_repair` or `retired`
- Employee: view own assigned assets (read-only, simplified resource)
- Asset status lifecycle enforcement: `available` → `assigned` → `under_repair` → `retired`
- Condition tracking: `excellent`, `good`, `fair`, `poor`
- Serial number uniqueness enforcement
- Warranty expiry tracking

### Out of scope
- Asset depreciation calculations
- Asset import from Excel (future)
- Asset images/photos (future — could use files table)
- Asset audit log / history trail
- Asset categories as a separate table (stored as string field)
- Asset checkout/return approval workflow

---

## Database Tables

### Prisma Schema

```prisma
enum AssetStatus {
  available
  assigned
  under_repair
  retired
}

enum AssetCondition {
  excellent
  good
  fair
  poor
}

model Asset {
  id                String         @id @db.Uuid
  name              String         @db.VarChar(255)
  description       String?        @db.Text
  serial_number     String         @unique @db.VarChar(255)
  asset_id          String         @unique @map("asset_id") @db.VarChar(20)
  brand             String?        @db.VarChar(100)
  model_name        String?        @map("model") @db.VarChar(100)
  location          String?        @db.VarChar(255)
  warranty_months   Int?           @map("warranty_months")
  is_active         Boolean        @default(true) @map("is_active")
  category          String         @db.VarChar(255)
  status            AssetStatus    @default(available)
  condition         AssetCondition @default(excellent)
  purchase_date     DateTime?      @db.Date
  purchase_cost     Decimal?       @db.Decimal(12, 2)
  warranty_expires_at DateTime?    @db.Date
  assigned_to       String?        @db.Uuid
  assigned_at       DateTime?      @db.Timestamptz
  created_at        DateTime       @default(now()) @db.Timestamptz
  updated_at        DateTime       @updatedAt @db.Timestamptz

  assignee          Employee?      @relation(fields: [assigned_to], references: [id])

  @@index([status])
  @@index([category])
  @@index([assigned_to])
  @@map("assets")
}
```

### Enums

- **AssetStatus:** `available`, `assigned`, `under_repair`, `retired`
- **AssetCondition:** `excellent`, `good`, `fair`, `poor`

---

## API Endpoints

### Admin Endpoints (guards: `JwtAuthGuard`, `AdminGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/assets` | Paginated list with filters |
| POST | `/api/v1/admin/assets` | Create asset |
| GET | `/api/v1/admin/assets/:id` | View asset detail |
| PATCH | `/api/v1/admin/assets/:id` | Update asset |
| DELETE | `/api/v1/admin/assets/:id` | Delete asset |
| POST | `/api/v1/admin/assets/:id/assign` | Assign to employee |
| POST | `/api/v1/admin/assets/:id/return` | Return from employee |

#### Admin Query Parameters (GET list)

`?search=macbook&category=Laptop&status=available&condition=good&assigned_to=<uuid>&sort_by=name&sort_order=asc&page=1&limit=15`

- `search` — matches against `name`, `serial_number`, `description`
- `category` — exact match
- `status` — exact match on enum
- `condition` — exact match on enum
- `assigned_to` — UUID of employee
- `sort_by` — one of: `name`, `category`, `status`, `purchase_date`, `created_at` (default: `created_at`)
- `sort_order` — `asc` or `desc` (default: `desc`)
- `page` — page number (default: 1)
- `limit` — items per page (default: 15, max: 100)

### Employee Endpoints (guards: `JwtAuthGuard`, `EmployeeGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/assets` | List my assigned assets |

#### Employee Query Parameters

`?page=1&limit=15`

---

## Resource Shapes

### AssetResource (Admin)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "asset_id": "AST000001",
  "name": "MacBook Pro 14",
  "description": "M3 Pro chip, 18GB RAM, 512GB SSD",
  "serial_number": "C02XG2JHJG5H",
  "brand": "Apple",
  "model": "MacBook Pro 14-inch M3 Pro",
  "location": "Office A - Floor 2",
  "category": "Laptop",
  "status": "assigned",
  "condition": "good",
  "purchase_date": "2025-06-15",
  "purchase_cost": 2499.99,
  "warranty_expires_at": "2027-06-15",
  "assigned_to": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "name": "Ahmed Essam",
    "employee_id": "EMP005"
  },
  "assigned_at": "2025-07-01T09:00:00.000Z",
  "created_at": "2025-06-15T00:00:00.000Z",
  "updated_at": "2025-07-01T09:00:00.000Z"
}
```

### AssetResource (Employee — simplified)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "MacBook Pro 14",
  "description": "M3 Pro chip, 18GB RAM, 512GB SSD",
  "serial_number": "C02XG2JHJG5H",
  "category": "Laptop",
  "condition": "good",
  "assigned_at": "2025-07-01T09:00:00.000Z"
}
```

---

## Validation Rules

### Create Asset (`CreateAssetDto`)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255 |
| `description` | optional, string, maxLength: 2000 |
| `serial_number` | required, string, maxLength: 255, unique across all assets |
| `category` | required, string, maxLength: 255 |
| `brand` | optional, string, maxLength: 100 |
| `model` | optional, string, maxLength: 100 |
| `location` | optional, string, maxLength: 255 |
| `warranty_months` | optional, integer, min: 0 |
| `condition` | required, enum: `excellent`, `good`, `fair`, `poor` |
| `purchase_date` | optional, ISO date string, must be in the past or today |
| `purchase_cost` | optional, number, min: 0 |
| `warranty_expires_at` | optional, ISO date string, must be after `purchase_date` if both provided |
| `status` | optional, enum: `available`, `under_repair`, `retired` (default: `available`; cannot set `assigned` directly) |

### Update Asset (`UpdateAssetDto`)

Same as create but all fields are optional. `serial_number` uniqueness checked excluding current asset. Cannot set `status` to `assigned` directly — use the assign endpoint. Cannot update `assigned_to` or `assigned_at` directly.

### Assign Asset (`AssignAssetDto`)

| Field | Rules |
|---|---|
| `employee_id` | required, UUID, must reference existing employee |

### Return Asset

No body required. Sets `assigned_to = null`, `assigned_at = null`, `status = available`.

---

## Business Rules

1. **Assign:** Asset must have `status = available`. If already `assigned`, `under_repair`, or `retired`, return 409 Conflict. The operation runs inside a Prisma transaction that issues `SELECT ... FOR UPDATE` on the asset row so concurrent assigns are serialized; the second transaction observes the new status and returns 409.
2. **Return:** Asset must have `status = assigned` and `assigned_to` must not be null. If not assigned, return 409 Conflict. Runs inside a Prisma transaction with `SELECT ... FOR UPDATE` on the asset row for symmetry with assign.
3. **Soft-delete:** DELETE sets `is_active = false` (row is preserved for audit/history). Asset can only be soft-deleted if `status` is `available` or `retired`. Assigned or under-repair assets return 409. Attempting to delete an already-inactive asset returns 404.
4. **Serial number:** Must be globally unique. Return 409 on duplicate.
5. **Asset ID auto-generation:** Generate `asset_id` via a PostgreSQL `SEQUENCE` named `asset_id_seq` (created in the initial migration, alongside the `assets` table). On create, the service calls `nextval('asset_id_seq')` inside the same transaction as the INSERT and formats it as `AST{numeric zero-padded to 6 digits}` (e.g., `AST000001`, `AST000042`). The sequence is atomic by construction — no read-then-write race — and supports up to 999,999 assets per deployment.
6. **Warranty auto-calculation:**
   - **On create:** If `purchase_date` and `warranty_months` are both provided, auto-calculate `warranty_expires_at = purchase_date + warranty_months`.
   - **On update (PATCH):** If the request body changes `purchase_date` or `warranty_months`, recalculate `warranty_expires_at` using the post-update values. An explicit `warranty_expires_at` in the same PATCH body takes precedence over the auto-calculated value.
7. **Status transitions:** Only valid transitions are enforced:
   - `available` → `assigned` (via assign endpoint)
   - `assigned` → `available` (via return endpoint)
   - `available` → `under_repair` (via update)
   - `under_repair` → `available` (via update)
   - Any status → `retired` (via update, but `assigned` must be returned first)
   - `retired` → `available` (via update — for recommissioning or correcting accidental retirement). To move a retired asset to any other state (e.g., `under_repair` or `assigned`), admin must first PATCH it to `available`, then use the appropriate endpoint.
8. **Active-only visibility:** All admin and employee list, detail, update, assign, and return endpoints filter `is_active = true` by default. Operations targeting a soft-deleted asset (`is_active = false`) return 404.

---

## Frontend Pages

> Frontend is covered in M24 (Assets & Docs Pages). This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/asset/asset.module.ts
src/asset/asset.service.ts
src/asset/asset.controller.ts          — Admin routes
src/asset/asset-employee.controller.ts — Employee routes
src/asset/dto/create-asset.dto.ts
src/asset/dto/update-asset.dto.ts
src/asset/dto/assign-asset.dto.ts
src/asset/dto/query-asset.dto.ts
src/asset/entities/asset.entity.ts     — Response serialization
src/asset/asset.service.spec.ts
src/asset/asset.controller.spec.ts
src/asset/asset-employee.controller.spec.ts
prisma/migrations/XXXXXX_create_assets_table/migration.sql
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `src/common/guards/jwt-auth.guard.ts` | Auth guard for all endpoints |
| `src/common/guards/admin.guard.ts` | Admin-only guard for admin endpoints |
| `src/common/guards/employee.guard.ts` | Employee guard for employee endpoints |
| `src/common/dto/pagination.dto.ts` | Base pagination query params |
| `src/common/interceptors/response.interceptor.ts` | Wraps all responses in `{ status, message, data }` |
| `src/employee/employee.service.ts` | Validate employee existence for assignment |
| `prisma/schema.prisma` | Add Asset model and enums |

---

## Implementation Steps

1. Add `AssetStatus` and `AssetCondition` enums to Prisma schema
2. Add `Asset` model to Prisma schema with all fields, indexes, and relation to Employee
3. Run `prisma migrate dev` to generate the migration, then manually edit the generated SQL to add `CREATE SEQUENCE asset_id_seq START 1` alongside the `assets` table creation (Prisma has no native abstraction for standalone sequences)
4. Create `CreateAssetDto`, `UpdateAssetDto`, `AssignAssetDto`, `QueryAssetDto` with Zod schemas from @hrm/dto
5. Create `AssetService` with CRUD, assign, return, and query methods
6. Implement assign logic inside a Prisma transaction with `SELECT ... FOR UPDATE` on the asset row: re-check status is `available`, validate employee exists, update asset
7. Implement return logic inside a Prisma transaction with `SELECT ... FOR UPDATE` on the asset row: re-check status is `assigned`, clear assignment fields
8. Implement delete guard: reject if asset is assigned or under repair
9. Create `AssetController` (admin) — thin controller, delegates to service
10. Create `AssetEmployeeController` — read-only, scoped to `req.user.id`
11. Create `AssetModule` with controller and service registration
12. Register module in `AppModule`
13. Write unit tests for `AssetService` (business rules, status transitions)
14. Write e2e tests for admin endpoints: CRUD success, assign, return, 401, 409, 422
15. Write e2e tests for employee endpoint: list own assets, cannot see others

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/assets` returns paginated list with `{ status: true, message, data: { items, meta } }` format
- [ ] Pagination meta includes `page`, `limit`, `total`, `totalPages`
- [ ] Search filter matches against `name`, `serial_number`, `description`
- [ ] Filters work: `category`, `status`, `condition`, `assigned_to`
- [ ] Sorting works: `sort_by` and `sort_order` params
- [ ] `POST /api/v1/admin/assets` creates asset with `status = available` by default
- [ ] `POST /api/v1/admin/assets` auto-generates `asset_id` in `AST{6-digit padded}` format via `asset_id_seq` (e.g., `AST000001`, `AST000042`)
- [ ] `POST /api/v1/admin/assets` returns 409 for duplicate `serial_number`
- [ ] `POST /api/v1/admin/assets` returns 422 for invalid enum values
- [ ] `GET /api/v1/admin/assets/:id` returns full asset resource with nested assignee
- [ ] `GET /api/v1/admin/assets/:id` returns 404 for non-existent asset
- [ ] `PATCH /api/v1/admin/assets/:id` updates only provided fields
- [ ] `PATCH /api/v1/admin/assets/:id` cannot set status to `assigned` directly
- [ ] `PATCH /api/v1/admin/assets/:id` allows `retired → available` transition; disallows `retired → under_repair` or `retired → assigned` (must route via `available` first)
- [ ] `PATCH /api/v1/admin/assets/:id` recalculates `warranty_expires_at` when `purchase_date` or `warranty_months` changes, unless an explicit `warranty_expires_at` is provided in the body
- [ ] `DELETE /api/v1/admin/assets/:id` soft-deletes (sets `is_active = false`, row preserved) when status is `available` or `retired`
- [ ] `DELETE /api/v1/admin/assets/:id` returns 409 when asset is `assigned` or `under_repair`
- [ ] `DELETE /api/v1/admin/assets/:id` returns 404 when target asset is already `is_active = false`
- [ ] Soft-deleted assets (`is_active = false`) are excluded from all list and detail endpoints by default
- [ ] GET, PATCH, DELETE, assign, and return on a soft-deleted asset return 404
- [ ] `POST /api/v1/admin/assets/:id/assign` sets `status = assigned`, `assigned_to`, `assigned_at`
- [ ] `POST /api/v1/admin/assets/:id/assign` returns 409 if asset is already assigned
- [ ] `POST /api/v1/admin/assets/:id/assign` returns 409 if asset is `under_repair` or `retired`
- [ ] `POST /api/v1/admin/assets/:id/assign` returns 404 if employee does not exist
- [ ] `POST /api/v1/admin/assets/:id/return` sets `status = available`, clears `assigned_to` and `assigned_at`
- [ ] `POST /api/v1/admin/assets/:id/return` returns 409 if asset is not currently assigned
- [ ] `GET /api/v1/employee/assets` returns only assets assigned to the authenticated employee
- [ ] `GET /api/v1/employee/assets` returns simplified resource (no `purchase_cost`, no `status`)
- [ ] Employee cannot see assets assigned to other employees
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] All endpoints have service-layer unit tests covering every branching path (success, 404, 409, 422); guard-layer behavior (401, 403) and HTTP e2e coverage are deferred to M32 per Clarification Q6

---

## Log

| Date | Event | Notes |
|---|---|---|
