# Phase 1 — Data Model

**M28 ships no database tables and no Prisma changes.** The "data model" for this frontend module is the client-side state shape that the shell relies on.

---

## Client State

### `usePortalAuthStore` (Zustand) — new

```ts
type PortalAuthState  = { employee: EmployeeProfile | null };
type PortalAuthActions = {
  setEmployee: (e: EmployeeProfile) => void;
  clear: () => void;
};
```

- **Hydrated from:** `apps/web/app/[locale]/portal/(portal)/layout.tsx` (an RSC) calls `serverApiFetch('/employee/profile', {}, locale)`, then `<PortalShellClient employee={...}>` calls `usePortalAuthStore.setState({ employee })` synchronously on render + in `useEffect` for re-sync.
- **Cleared on:** logout (`usePortalLogout.onSettled` → `usePortalAuthStore.getState().clear()`).
- **Not persisted.** The httpOnly cookie is the source of truth across reloads; the layout re-fetches and re-hydrates.
- **Read by:** `PortalTopNav` and `PortalSidebar` via `useShallow` or single-field selectors (`(s) => s.employee?.name`, etc.) to keep re-render churn down.

### `useUIStore` (existing) — no shape change

Used here only via `pushToast({ variant, title, description? })` for login / forgot / reset success and error toasts. Never `sonner.toast` directly.

---

## Server-State Cache Keys (TanStack Query)

| Key | Source endpoint | Refetch policy | Consumed by |
|---|---|---|---|
| `['portal', 'profile']` | `GET /api/v1/employee/profile` | Default (window focus, mount) | **Not** the shell — reserved for M31 Profile page. Created here so the hook exists. |
| `['portal', 'unread-count']` | `GET /api/v1/employee/notifications/unread-count` | `refetchInterval: 60_000`, `refetchIntervalInBackground: false` | `PortalTopNav` notification badge |

The shell layout does NOT use TanStack Query for the current employee — the RSC pattern (`stores/portalAuth.ts` seeded from server) replaces that.

---

## API Response Shapes (consumed)

These shapes are also documented in `contracts/consumed-endpoints.md`. Listed here as the type contract the client relies on.

### `EmployeeProfile` (extended in this module)

```ts
// packages/types/src/auth.ts — MODIFIED
export interface EmployeeProfile {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  status: UserStatus;
  avatarUrl?: string | null;                              // ADDED — optional
  department?: { id: string; name: string } | null;       // ADDED — optional
  position?:   { id: string; name: string } | null;       // ADDED — optional
}
```

### Unread count payload

```ts
{ status: true, data: { unread_count: number } }
```

Field name is **snake_case** — the M16 notification controller does not pass its payload through the camelCase serializer used elsewhere. M28 types and consumers match the wire format exactly. (Corrected after PR #36 review.)

---

## State Transitions

```
[unauthenticated]
   │
   │ POST /auth/employee/login (200)
   │ → backend sets hrm_access_token cookie
   ▼
[authenticated, store empty]
   │
   │ RSC layout fetches /employee/profile
   │ → PortalShellClient hydrates usePortalAuthStore
   ▼
[authenticated, store hydrated]
   │
   │ logout (POST /auth/logout, success or failure)
   │ → store.clear() + queryClient.clear()
   │ → router.replace('/portal/login')
   ▼
[unauthenticated]
```

Failure modes within the authenticated states:
- 401 from any `apiFetch` call → silent refresh in `client.ts` → on refresh failure, `window.location.href = '/<locale>/portal/login'`.
- 401 from `serverApiFetch` in the RSC layout → catch → `redirect('/<locale>/portal/login')` from `next/navigation`.

No other state-transition edges exist in this module.
