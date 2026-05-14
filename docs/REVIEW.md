# Docs & Specs Review — Pre-Implementation Audit

Reviewed on: 2026-04-09
Branch: `pass-hrm-speckit`
Reviewer: Claude Code

---

## Summary

| Severity | Count | Status |
|----------|-------|--------|
| 🔴 Critical | 1 | ❓ Needs decision |
| 🟡 Medium | 2 | ❓ Needs decision |
| 🟢 Minor | 1 | Ready to fix |

---

## 🔴 Critical — Backend DTO Validation Strategy

**Conflict between:** `CLAUDE.md` vs `specs/001-project-setup/spec.md`

**CLAUDE.md says:**
> `class-validator + class-transformer for DTOs`

**spec/001 says:**
> `zod-validation.pipe.ts` — Zod-based pipe, and `packages/dto` holds shared Zod schemas used by both API and web

**Why it matters:**
These are mutually exclusive. The Zod approach is architecturally stronger because `packages/dto` shares validation schemas between NestJS and Next.js — one schema, two consumers. class-validator cannot be shared with the frontend.

**Decision required:**
- [ ] **Option A — Zod** (recommended): Use `packages/dto` Zod schemas in the API via a custom `ZodValidationPipe`. Frontend reuses same schemas. Fix CLAUDE.md to say Zod.
- [ ] **Option B — class-validator**: Keep NestJS default. Frontend uses separate Zod schemas. Remove `packages/dto` from M01 scope or repurpose it to types-only.

**Files to update after decision:**
- `CLAUDE.md` (line: "class-validator + class-transformer for DTOs")
- `specs/001-project-setup/spec.md` if Option B chosen

---

## 🟡 Medium — `refresh_tokens.revoked` Column Shape

**Conflict between:** `docs/database.md` vs `specs/002-authentication/spec.md`

**docs/database.md:**
```
revoked_at | TIMESTAMP | NULLABLE | Set when rotated or logged out
```

**specs/002 Prisma schema:**
```prisma
revoked Boolean @default(false)
```

**Why it matters:**
These produce different SQL columns. Whichever is chosen must be consistent across `database.md`, `spec.md`, and the actual Prisma migration. A mismatch will cause the auth module to fail at runtime.

**Decision required:**
- [ ] **Option A — `revoked_at DateTime?`** (recommended): Nullable timestamp. Truthy = revoked. Also tells you *when* it was revoked — useful for audit logs and cleanup jobs (`DELETE WHERE revoked_at < NOW() - INTERVAL '30 days'`).
- [ ] **Option B — `revoked Boolean`**: Simpler. Boolean flag. No timestamp info.

**Files to update after decision:**
- `docs/database.md` → `refresh_tokens` table
- `specs/002-authentication/spec.md` → Prisma schema block + `RefreshToken` model

---

## 🟡 Medium — `roles.is_default` Missing from spec/003

**Conflict between:** `docs/database.md` vs `specs/003-rbac-permissions/spec.md`

**docs/database.md:**
```
is_default | BOOLEAN | DEFAULT false | Assigned to new employees by default
```

**specs/003 Prisma schema:**
```prisma
model Role {
  id          String   @id @db.Uuid
  name        String   @unique
  displayName String   @map("display_name")
  description String?
  target      String   // 'admin' | 'employee'
  isSystem    Boolean  @default(true) @map("is_system")
  // ← is_default is MISSING
}
```

**Why it matters:**
M04 (Employee API) needs `is_default` to auto-assign a role when creating a new employee. If M03 doesn't add this column, M04 either breaks or has to reach back and alter the `roles` table — violating the module ownership rule.

**Decision required:**
- [ ] **Option A — Add `is_default` to spec/003** (recommended): Add `isDefault Boolean @default(false) @map("is_default")` to the Role Prisma model. Seed the `Employee` role with `is_default: true`.
- [ ] **Option B — Remove from database.md**: Drop `is_default` from database.md. M04 hard-codes the default role name instead of querying for it.

**Files to update after decision:**
- `specs/003-rbac-permissions/spec.md` → Prisma schema block
- `docs/database.md` → `roles` table (if Option B)

---

## 🟢 Minor — Junction Table PK Strategy Mismatch

**Conflict between:** `docs/database.md` vs `specs/003-rbac-permissions/spec.md`

**docs/database.md** defines `role_permissions`, `admin_roles`, `employee_roles` with **composite PKs only**:
```
role_permissions:
  role_id       UUID   FK → roles.id       Composite PK
  permission_id UUID   FK → permissions.id  Composite PK
```

**specs/003 Prisma schema** adds a **separate UUID `id` PK** + composite unique constraint:
```prisma
model RolePermission {
  id           String @id @db.Uuid
  roleId       String @map("role_id") @db.Uuid
  permissionId String @map("permission_id") @db.Uuid
  // + @@unique([roleId, permissionId])
}
```

**Why it matters:**
Not a functional bug — both work. But the docs are misleading. Developers reading `database.md` will design differently than what the spec produces.

**No decision needed** — the spec's approach (UUID PK on junction tables) is the correct Prisma-idiomatic pattern. `database.md` just needs to be updated to match.

**Fix:** Update `database.md` junction table definitions to add the `id UUID PK` column and change composite PK to unique constraint.

---

## Everything Consistent ✓

These areas were checked and are in full agreement across CLAUDE.md, architecture.md, database.md, and all specs:

| Area | Status |
|------|--------|
| No `tenant_id` anywhere — clean PaaS model | ✓ |
| PostgreSQL + Prisma, UUIDs for all PKs | ✓ |
| Module dependency graph (STATUS.md ↔ dependencies.md) | ✓ |
| Auth dual-context: same cookie name, JWT payload carries `type` | ✓ |
| NestJS request flow: Guard → Controller → Service → Prisma | ✓ |
| Response format `{ status, message, data }` | ✓ |
| Error response format `{ status: false, message, errors }` | ✓ |
| File storage abstraction (local/S3), `files` table | ✓ |
| All 33 modules `not-started` — correct fresh start | ✓ |
| RTL/i18n (ar + en) from day one on frontend | ✓ |
| Soft deletes via `deleted_at DateTime?` where noted | ✓ |
| Shared types in `packages/types` imported as `@hrm/types` | ✓ |

---

## Action Items

| # | Issue | Owner | Blocked? |
|---|-------|-------|----------|
| 1 | Decide Zod vs class-validator, update CLAUDE.md + spec/001 | You | Blocks M01 |
| 2 | Decide `revoked_at` vs `revoked` boolean, update database.md + spec/002 | You | Blocks M02 |
| 3 | Add `is_default` to spec/003 Role model (or drop from database.md) | You | Blocks M03/M04 |
| 4 | Update database.md junction tables to match spec/003 UUID PK pattern | Claude | Ready now |
