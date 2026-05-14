# State Management

**Zustand** is the only client state library. Don't reach for Redux, Recoil, Jotai, or sprawling Context providers. Don't store server data that TanStack Query already caches.

---

## When to Use What

| Concern | Put it in… |
|---------|-----------|
| Data fetched from the backend | TanStack Query |
| Current user, auth state | **Zustand store** |
| Form field state | `react-hook-form` |
| A modal's open/close for one component | `useState` |
| Toast queue, global drawer | **Zustand store** |
| Route params, search params | `useParams` / `useSearchParams` |

Rule of thumb: Zustand for **client state shared across unrelated trees**. Everything else stays local.

---

## File Layout

```
stores/
  auth.ts     # current user state
  ui.ts       # toast queue, global loading states
```

One store per domain. Don't create a "root store" that pulls everything into one file.

---

## Store Pattern

```ts
// stores/ui.ts
import { create } from 'zustand';
import { toast } from 'sonner';

type ToastVariant = 'success' | 'error' | 'info' | 'warning';
type Toast = { id: string; variant: ToastVariant; title: string; description?: string };
type UIState = { toasts: Toast[] };
type UIActions = {
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
};

export const useUIStore = create<UIState & UIActions>()((set) => ({
  toasts: [],
  pushToast: (t) => {
    const id = crypto.randomUUID();
    const opts = t.description ? { description: t.description } : undefined;
    if (t.variant === 'success') toast.success(t.title, opts);
    else if (t.variant === 'error') toast.error(t.title, opts);
    else if (t.variant === 'warning') toast.warning(t.title, opts);
    else toast.info(t.title, opts);
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
```

**Rules:**
- Separate `State` and `Actions` types.
- No computed state inside the store — derive in selectors.
- Persist only what needs to survive a refresh (`partialize`).
- **Tokens stay in httpOnly cookies** — never persist auth tokens in Zustand or `sessionStorage`.

---

## Toasts — Use `useUIStore`, Never Sonner Directly

`pushToast` bridges the Zustand queue to sonner — it calls `toast.success/error/warning/info()` internally. **Never import `toast` from `sonner` in a component or hook.**

```tsx
// ✅ Correct — works anywhere (client components, hooks)
import { useUIStore } from '@/stores/ui';
useUIStore.getState().pushToast({ variant: 'success', title: t('employee.created') });

// ❌ Wrong — bypasses the store, breaks test doubles
import { toast } from 'sonner';
toast.success('Employee created');
```

---

## Auth Store — Hydration from RSC

`useAuthStore` holds the current admin user. **The user is fetched server-side** (RSC layout calls `/auth/me`) and passed as a prop into the client boundary. Hydrate with `useEffect`:

```tsx
// components/dashboard/layout/DashboardShellClient.tsx  ('use client')
import { useEffect } from 'react';
import type { AdminProfile } from '@hrm/types';
import { useAuthStore } from '@/stores/auth';

export function DashboardShellClient({ user, children }: { user: AdminProfile; children: React.ReactNode }) {
  const setUser = useAuthStore((s) => s.setUser);
  useEffect(() => { setUser(user); }, [user, setUser]);
  return <>{children}</>;
}
```

In client components, read the current user via a selector:

```tsx
const user = useAuthStore((s) => s.user);
```

Do NOT fetch `/auth/me` from a client component — the RSC layout already has it.

---

## Selectors — Always Use Them

Subscribing to the whole store re-renders on every change:

```tsx
// ✅ re-renders only when isAuthenticated changes
const isAuthenticated = useAuthStore((s) => !!s.user);

// ❌ re-renders when ANY field changes
const { user } = useAuthStore();
```

For multiple fields use `useShallow`:

```tsx
import { useShallow } from 'zustand/shallow';
const { user, role } = useAuthStore(useShallow((s) => ({ user: s.user, role: s.role })));
```

---

## Actions — Keep Them Minimal

Store actions only mutate state. API calls belong in hooks:

```ts
// hooks/useLogin.ts
export function useLogin() {
  const setUser = useAuthStore((s) => s.setUser);
  return async (payload: LoginPayload) => {
    const result = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUser(result.data.user);
  };
}
```

---

## Resetting State on Logout

Every store that holds user-scoped data must expose a `clear()` action. Call them together on logout:

```ts
// hooks/useLogout.ts
export function useLogout() {
  return async () => {
    await apiFetch('/auth/logout', { method: 'POST' });
    useAuthStore.getState().clear();
    // UI store stays (toasts, dark mode)
  };
}
```

---

## What NOT to Store

- Backend data TanStack Query caches (employee list, leave balance, etc.)
- Form values — use `react-hook-form`
- Ephemeral UI state for one component — use `useState`
- Derived values — compute in a selector
