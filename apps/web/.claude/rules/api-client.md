# API Client

`apiFetch` in `lib/api/client.ts` is the **only** HTTP function for backend calls. Never call `fetch` directly in components or hooks — auth refresh, `Accept-Language`, and error normalisation all depend on going through it.

---

## Client-Side Usage

```ts
import { apiFetch } from '@/lib/api/client';

// Inside a TanStack Query hook
const { data } = useQuery({
  queryKey: ['employees', page],
  queryFn: () => apiFetch<PaginatedResponse<Employee>>(`/admin/employees?page=${page}`),
});
```

---

## Server-Side Usage (RSC / Route Handlers)

Pass locale explicitly — `document.documentElement.lang` is unavailable on the server:

```ts
import { getLocale } from 'next-intl/server';
import { apiFetch } from '@/lib/api/client';

export default async function EmployeesPage() {
  const locale = await getLocale();
  const data = await apiFetch<Employee[]>('/admin/employees', {}, locale);
}
```

---

## Network Logging (Development)

Log every request and response in development. In production log only failures (`status >= 500` and network errors).

**Always redact** from logged request bodies: `password`, `password_confirmation`, `token`, `otp`.
Never log full auth values — first 6 chars max if absolutely needed.

---

## Response Envelope

The HRM backend wraps every response:

```json
{ "status": true, "message": "Employees retrieved", "data": { … } }
{ "status": true, "message": "…", "data": [ … ], "meta": { "page": 1, "limit": 20, "total": 234, "totalPages": 12 } }
{ "status": false, "message": "Validation failed", "errors": { "email": ["…"] } }
```

Unwrap at the hook boundary — UI code should never see the envelope shape.

---

## Error Handling

`ApiError` from `lib/api/client.ts` is the only error type hooks handle. Map errors to behaviour:

| Status | Behaviour |
|--------|-----------|
| 401 | `apiFetch` auto-refreshes token (per-role) then redirects to login. Hooks don't handle 401 manually. |
| 422 | Pass `errors` to `react-hook-form` via `setError` — fields highlight inline. |
| 429 | Show toast with backend message (already translated via `Accept-Language`). |
| 5xx | Generic toast ("Something went wrong"). |

---

## Auth Tokens

Tokens are **httpOnly cookies**, split by role so admin and employee sessions can coexist in one browser jar:

- `hrm_admin_access_token` / `hrm_admin_refresh_token` — set by `POST /auth/admin/login`, cleared by `POST /auth/admin/logout`.
- `hrm_employee_access_token` / `hrm_employee_refresh_token` — set by `POST /auth/employee/login`, cleared by `POST /auth/employee/logout`.

Never store tokens in `localStorage` or `sessionStorage` — XSS risk.

**Refresh endpoints are role-specific too**: `POST /auth/admin/refresh` and `POST /auth/employee/refresh`. `apiFetch` picks the right one from `window.location.pathname` (`/portal/*` → employee, anything else → admin) and tracks an independent `refreshPromise` per role so a 401 in one tab doesn't piggyback on the other tab's refresh.

**On logout**: call the role's logout endpoint, clear that role's Zustand store (`useAuthStore` for admin, `usePortalAuthStore` for employee), and redirect to the matching login page. The other role's session is unaffected.

---

## Query Params Convention

Use `URLSearchParams` for anything with optional filters rather than string interpolation:

```ts
const params = new URLSearchParams({ page: String(page), limit: String(limit) });
if (search) params.set('search', search);
apiFetch(`/admin/employees?${params}`);
```
