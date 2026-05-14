# Contract: API Client (`lib/api/client.ts`)

**Module**: M018 | **Date**: 2026-04-29

---

## Purpose

`apiFetch<T>()` is the single fetch wrapper used by all client-side data-fetching hooks in downstream modules (M19–M32). It enforces cookie forwarding, locale-aware `Accept-Language` header, and automatic 401 → token-refresh → retry behavior.

---

## Interface

```ts
// Primary export — all API calls go through this
export async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T>

// Error class thrown on non-2xx responses
export class ApiError extends Error {
  readonly status: number
  readonly errors?: Record<string, string[]>
}
```

---

## Behavior Contract

| Scenario | Behavior |
|----------|----------|
| 2xx response | Parse JSON and return as `T` |
| 401 response | Call `POST /auth/refresh`; if ok, retry original request and return result |
| 401 response + refresh fails | Redirect to `/{locale}/login` (dashboard) or `/{locale}/portal/login` (portal); throw `Error('Unauthenticated')` |
| 401 response + refresh ok + retry fails | Same as "refresh fails" — redirect to login |
| Non-2xx, non-401 response | Parse JSON error body; throw `ApiError(status, message, errors)` |
| Network error | Propagates as native `TypeError` (no special handling) |

---

## Headers Sent on Every Request

| Header | Value | Source |
|--------|-------|--------|
| `Content-Type` | `application/json` | Hardcoded |
| `Accept` | `application/json` | Hardcoded |
| `Accept-Language` | Current locale | `document.documentElement.lang` (fallback `'en'`) |
| `credentials` | `include` | Sends `hrm_access_token` httpOnly cookie automatically |

---

## Constraints

- **Browser-only**: Uses `document.documentElement.lang` and `window.location.href`. Do not call from Server Components.
- **Caller provides full type**: `apiFetch<ApiResponse<EmployeeResource[]>>('/admin/employees')` — the generic `T` is the entire response shape including the `{ status, message, data }` wrapper.
- **No retry on other errors**: Only 401 triggers a retry. Network errors, 500s, 422s are thrown immediately.
- **Path is relative**: Prefix is `NEXT_PUBLIC_API_URL` (e.g., `http://localhost:3001/api/v1`). Pass `/admin/employees` not `http://...`.

---

## Usage Example (downstream modules)

```ts
import { apiFetch } from '@/lib/api/client'
import type { ApiResponse, EmployeeResource } from '@hrm/types'

const response = await apiFetch<ApiResponse<EmployeeResource[]>>('/admin/employees?page=1')
```
