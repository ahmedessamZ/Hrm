# Research: M03 — RBAC & Permissions

All unknowns resolved via spec clarifications (2026-04-14). No external research needed — decisions are enumerated below.

---

## Decision Log

### 1. Caching Strategy for Permission Checks

**Decision**: Request-scoped `Map` stored directly on `req` object, keyed by `"rbac:{userId}:{userType}"`.

**Rationale**: Avoids repeated DB queries when multiple guards fire on the same request (e.g., both `RolesGuard` and `PermissionsGuard` on the same handler). Cache is discarded automatically after the request completes — no stale data risk, no external dependency.

**Alternatives Considered**:
- Redis / in-process TTL cache: rejected — cross-request caching risks serving stale permissions after a role is changed; overkill for per-request enforcement
- No cache: rejected — would hit DB twice per request when both guards are active

**Implementation sketch**:
```typescript
const cacheKey = `rbac:${userId}:${userType}`;
const req = context.switchToHttp().getRequest();
if (req[cacheKey]) return req[cacheKey] as string[];
const permissions = await this.prisma... // single join query
req[cacheKey] = permissions;
return permissions;
```

---

### 2. Guard Placement

**Decision**: `RolesGuard` and `PermissionsGuard` live in `apps/api/src/rbac/guards/`, exported from `RbacModule`.

**Rationale**: Both guards depend on `RbacService` → `PrismaService`. `CommonModule` is a thin infrastructure layer (interceptors, filters, pipes — no DB dependencies). Adding DB-dependent guards there would violate its role.

**`AdminGuard` / `EmployeeGuard` exception**: These check `req.user.type` only — no DB query. They belong in `common/guards/` and are registered in `CommonModule`.

---

### 3. RbacModule Scope

**Decision**: `@Global()` — declared once in `AppModule`.

**Rationale**: All 14+ feature modules need `RolesGuard`, `PermissionsGuard`, and `RbacService`. Making each import `RbacModule` explicitly adds noise with no architectural benefit. Mirrors the pattern used by `ConfigModule`, `PrismaModule`, and `ThrottlerModule` in this project.

---

### 4. Seed File Integration

**Decision**: Plain Prisma calls appended to `apps/api/prisma/seed.ts`. The `SeedService` NestJS injectable also exists for programmatic use, but `seed.ts` does not bootstrap a NestJS app.

**Rationale**: The existing `seed.ts` uses a plain `PrismaClient`. Bootstrapping a NestJS app context for seeding adds fragility and startup overhead with no benefit.

**Idempotency pattern**:
```typescript
// Permissions — upsert by unique `key`
await prisma.permission.upsert({ where: { key }, update: {}, create: { ... } });

// Roles — upsert by unique `name`
await prisma.role.upsert({ where: { name }, update: {}, create: { ... } });

// Role-permission mappings — skip duplicates
await prisma.rolePermission.createMany({ data: [...], skipDuplicates: true });
```

---

### 5. `req.user` Shape

**Decision**: Guards access `user.id`, not `user.sub`.

**Rationale**: M02's `JwtStrategy.validate()` returns `{ id: payload.sub, type: payload.type }`. The `req.user` type is `AuthUser = { id: string; type: 'admin' | 'employee' }`. The spec pseudocode used `user.sub` — that is a documentation error, not the actual interface.

---

### 6. Async Guard Pattern

**Decision**: Guards implement `CanActivate` as `async canActivate(): Promise<boolean>`.

**Rationale**: NestJS accepts `boolean | Promise<boolean> | Observable<boolean>` from `canActivate`. Since permission checks require async Prisma queries, guards must return `Promise<boolean>`.

**Pattern**:
```typescript
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true; // no @Roles() = unrestricted
    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser;
    const userRoles = await this.rbacService.getUserRoles(req, user.id, user.type);
    if (!userRoles.some(r => roles.includes(r))) {
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
```

---

### 7. Permission Query Strategy

**Decision**: Single Prisma query using nested `include`, flattened in application code.

**Rationale**: One round-trip to DB regardless of how many roles a user has. Avoids N+1.

**Pattern**:
```typescript
// Admin user
const admin = await this.prisma.admin.findUnique({
  where: { id: userId },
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
// Flatten to unique permission keys
const keys = [...new Set(
  admin?.adminRoles.flatMap(ar =>
    ar.role.rolePermissions.map(rp => rp.permission.key)
  ) ?? []
)];
```

---

### 8. OR vs AND Logic for Guards

**Decision**: `@Roles()` = OR logic (any listed role grants access). `@Permissions()` = AND logic (all listed permissions required).

**Rationale**: Defined in spec. Role checks are inclusive (HR Manager OR HR Staff can list employees). Permission checks are restrictive (must have ALL required permissions for the action).

---

### 9. `isSystem` Flag

**Decision**: All 6 default roles seeded with `isSystem: true`. Application code (future role management endpoints) must refuse to delete roles where `isSystem = true`.

**Note**: M03 itself has no role management endpoints — this constraint is enforced by future modules.
