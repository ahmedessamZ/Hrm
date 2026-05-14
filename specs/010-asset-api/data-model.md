# Phase 1 Data Model — M10 Asset API

## Entities

### `Asset`

Single source-of-truth Prisma model for every tracked piece of company equipment.

| Field | Type | DB Column | Notes |
|---|---|---|---|
| `id` | `String` (UUID) | `id` | Primary key, id injected by IdGeneratorService, `@db.Uuid` |
| `asset_id` | `String` | `asset_id` | Unique human-readable ID, format `AST{6-digit}`, generated from `asset_id_seq` on create. `@db.VarChar(20)` |
| `name` | `String` | `name` | Required, `@db.VarChar(255)` |
| `description` | `String?` | `description` | Optional, `@db.Text`, max 2000 chars (enforced by Zod) |
| `serial_number` | `String` | `serial_number` | **Globally unique**, `@db.VarChar(255)` |
| `brand` | `String?` | `brand` | Optional, `@db.VarChar(100)` |
| `model_name` | `String?` | `model` (mapped) | Optional, `@db.VarChar(100)`. Prisma field named `model_name`; DB column `model`; API response key `"model"` |
| `location` | `String?` | `location` | Optional, `@db.VarChar(255)` |
| `warranty_months` | `Int?` | `warranty_months` | Optional, `min: 0`. Used to derive `warranty_expires_at` |
| `is_active` | `Boolean` | `is_active` | **Soft-delete flag.** `@default(true)`. DELETE sets to `false`; all reads filter `is_active = true` by default. *(Ratified deviation from constitution's `deleted_at` convention — see plan.md Complexity Tracking.)* |
| `category` | `String` | `category` | Required, `@db.VarChar(255)`. Stored as free-form string (no separate categories table per spec) |
| `status` | `AssetStatus` | `status` | Enum, `@default(available)` |
| `condition` | `AssetCondition` | `condition` | Enum, `@default(excellent)` |
| `purchase_date` | `DateTime?` | `purchase_date` | `@db.Date`. Must be in the past or today (Zod) |
| `purchase_cost` | `Decimal?` | `purchase_cost` | `@db.Decimal(12, 2)`. Currency is implicit per deployment (see research.md §6) |
| `warranty_expires_at` | `DateTime?` | `warranty_expires_at` | `@db.Date`. Auto-calculated from `purchase_date + warranty_months`; explicit body value wins on PATCH |
| `assigned_to` | `String?` (UUID) | `assigned_to` | `@db.Uuid`. FK → `employees.id`. Null when status ≠ `assigned` |
| `assigned_at` | `DateTime?` | `assigned_at` | `@db.Timestamptz`. Set by `/assign`; cleared by `/return` |
| `created_at` | `DateTime` | `created_at` | `@default(now())`, `@db.Timestamptz` |
| `updated_at` | `DateTime` | `updated_at` | `@updatedAt`, `@db.Timestamptz` |

**Indexes**

- Unique: `serial_number`, `asset_id`
- Non-unique: `status`, `category`, `assigned_to`, `is_active` (added for fast default-filter on list queries)

**Relationships**

- `assignee: Employee?` → `@relation(fields: [assigned_to], references: [id])`. Added the corresponding backward relation `assignedAssets: Asset[]` on the existing `Employee` model.

---

## Enums

### `AssetStatus`

| Value | Meaning |
|---|---|
| `available` | In inventory, not currently assigned. Eligible for assignment or status change. |
| `assigned` | Currently issued to an employee (`assigned_to` is set). |
| `under_repair` | Out of service pending repair. Cannot be assigned. |
| `retired` | End-of-operational-life. Can be reactivated to `available` (Q3 ratified). Cannot be assigned directly. |

### `AssetCondition`

| Value | Meaning |
|---|---|
| `excellent` | Like new. |
| `good` | Fully functional with minor wear. |
| `fair` | Functional with noticeable wear or degraded performance. |
| `poor` | Barely functional; candidate for repair or retirement. |

---

## State machine

```text
             ┌──────────────────────────────────────────────┐
             │                                              │
             │                                         (PATCH status=retired,
             │                                          must return first)
             ▼                                              │
    ┌────────────────┐   /assign (available→)      ┌────────────────┐
    │                │ ─────────────────────────▶  │                │
    │   available    │                              │    assigned    │
    │                │ ◀───────────────────────── │                │
    └────────────────┘   /return (assigned→)       └────────────────┘
       ▲      │   ▲
       │      │   │
       │      │   └─── PATCH status=available ◀───┐
       │      │                                     │
       │      │  PATCH status=under_repair          │
       │      ▼                                     │
       │  ┌────────────────┐   PATCH status=retired │
       │  │                │ ──────────────────────▶│
       │  │  under_repair  │                        │
       │  │                │                        │
       │  └────────────────┘                        │
       │                                            │
       │  PATCH status=available (Q3 reversible) ◀──┤
       │                                            │
       └────────── ┌────────────────┐ ◀─────────────┘
                   │                │
                   │    retired     │
                   │                │
                   └────────────────┘
```

See research.md §5 for the full valid/invalid transition table.

---

## Validation rules (summary — details in contracts)

All incoming payloads are parsed through Zod schemas in `@hrm/dto/asset`. Highlights that affect the data model:

- `serial_number` uniqueness is enforced by the DB (`@unique`) AND pre-checked in the service for a clean 409 (spec rule #4).
- `purchase_date` must be `<= today` (Zod).
- `warranty_expires_at` must be `> purchase_date` if both are provided (Zod cross-field).
- `status = 'assigned'` is never accepted through CREATE or PATCH (rejected at 422); use the assign endpoint.
- `assigned_to` and `assigned_at` are server-controlled; CREATE and PATCH reject them (rejected at 422).

---

## Migration outline

File: `apps/api/prisma/migrations/20260422NNNNNN_m10_assets/migration.sql`

```sql
-- 1. Enums
CREATE TYPE "AssetStatus" AS ENUM ('available', 'assigned', 'under_repair', 'retired');
CREATE TYPE "AssetCondition" AS ENUM ('excellent', 'good', 'fair', 'poor');

-- 2. asset_id sequence (manually added to the Prisma-generated migration)
CREATE SEQUENCE "asset_id_seq" START 1;

-- 3. Table
CREATE TABLE "assets" (
    "id"                  UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
    "asset_id"            VARCHAR(20)       NOT NULL UNIQUE,
    "name"                VARCHAR(255)      NOT NULL,
    "description"         TEXT,
    "serial_number"       VARCHAR(255)      NOT NULL UNIQUE,
    "brand"               VARCHAR(100),
    "model"               VARCHAR(100),
    "location"            VARCHAR(255),
    "warranty_months"     INTEGER,
    "is_active"           BOOLEAN           NOT NULL DEFAULT TRUE,
    "category"            VARCHAR(255)      NOT NULL,
    "status"              "AssetStatus"     NOT NULL DEFAULT 'available',
    "condition"           "AssetCondition"  NOT NULL DEFAULT 'excellent',
    "purchase_date"       DATE,
    "purchase_cost"       DECIMAL(12, 2),
    "warranty_expires_at" DATE,
    "assigned_to"         UUID              REFERENCES "employees"("id") ON DELETE SET NULL,
    "assigned_at"         TIMESTAMPTZ,
    "created_at"          TIMESTAMPTZ       NOT NULL DEFAULT now(),
    "updated_at"          TIMESTAMPTZ       NOT NULL
);

-- 4. Indexes
CREATE INDEX "assets_status_idx"       ON "assets"("status");
CREATE INDEX "assets_category_idx"     ON "assets"("category");
CREATE INDEX "assets_assigned_to_idx"  ON "assets"("assigned_to");
CREATE INDEX "assets_is_active_idx"    ON "assets"("is_active");
```

`ON DELETE SET NULL` on the `assigned_to` FK is a defense-in-depth guard; spec-level behavior is that an employee must be returned (and therefore unassigned) before they can be soft-deleted or hard-deleted. Should M04's delete flow ever slip past that invariant, the asset's `assigned_to` cleanly nulls rather than orphaning the row.
