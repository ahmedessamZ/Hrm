# Data Model: M01 — Project Setup & Monorepo Foundation

**Date**: 2026-04-09  
**Phase**: 1 — Design

---

## Domain Entities

M01 introduces **no domain entities**. The Prisma schema is intentionally empty at this stage — models are added by subsequent modules (M02+).

---

## Base Schema Conventions (enforced across all modules)

Every Prisma model added in M02+ **must** follow these conventions established in M01:

### Primary Key

```prisma
id String @id @db.Uuid
```

- UUID v4, database-generated
- All foreign keys reference `String @db.Uuid`

### Timestamps

```prisma
created_at DateTime @default(now())
updated_at DateTime @updatedAt
```

- `created_at` — set once on insert
- `updated_at` — auto-updated by Prisma on every write

### Table & Column Naming

```prisma
@@map("snake_case_table_name")
@map("snake_case_column_name")
```

- Prisma model names: `PascalCase` (TypeScript)
- Table names: `snake_case` (PostgreSQL)
- Column names: `snake_case` (PostgreSQL), accessed as `camelCase` in TypeScript via `@map`

### Soft Deletes (where applicable)

```prisma
deleted_at DateTime?
```

- Used on entities that require audit trail (employees, leave requests, etc.)
- `null` = active record; non-null = soft-deleted
- Applied per module spec — **not** a global default

### Example Model Shell

```prisma
model Example {
  id         String    @id @db.Uuid
  created_at DateTime  @default(now())
  updated_at DateTime  @updatedAt
  deleted_at DateTime?

  @@map("examples")
}
```

---

## Prisma Schema File

**Path**: `apps/api/prisma/schema.prisma`

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// Models added by subsequent modules.
// All models follow conventions documented in data-model.md.
```

---

## Non-Domain Types

### Pagination Meta (API response)

Not a DB entity — used in API response wrapper for all paginated endpoints.

```typescript
interface PaginationMeta {
  page:       number;  // current page (1-indexed)
  limit:      number;  // items per page
  total:      number;  // total record count
  totalPages: number;  // Math.ceil(total / limit)
}
```

### Health Data (API response)

```typescript
interface HealthData {
  uptime:    number;  // process.uptime() in seconds
  timestamp: string;  // new Date().toISOString()
}
```
