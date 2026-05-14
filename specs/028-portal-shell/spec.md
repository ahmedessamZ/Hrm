# M28 — Portal Shell & Auth

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M18
**Required by:** M29, M30, M31

---

## Spec

The Employee Portal shell providing mobile-first layout, authentication flows, and navigation structure for employees. The portal lives under `/portal/` on the same Next.js app as the HR Dashboard but uses a separate auth context (employee JWT cookie `hrm_access_token` with employee type claim). The layout is mobile-first with a bottom navigation bar on small screens and a sidebar on desktop. Authentication includes login, forgot password, and reset password pages consuming the employee auth endpoints from M02.

---

## Clarifications

### Session 2026-05-11

- Q: How should the portal shell obtain the current employee for TopNav/Sidebar (name, avatar, etc.)? → A: Portal `(portal)/layout.tsx` is an RSC; it calls `apiFetch('/employee/profile', {}, locale)` server-side and passes the profile into a new `PortalShellClient` boundary that hydrates a new `stores/portalAuth.ts` Zustand store. `usePortalProfile()` remains in this module but is consumed by M31 (Profile page), not by the shell.
- Q: Where does the TopNav notification bell navigate to? → A: To `/portal/notifications` — a 6th portal route outside the 5-tab BottomNav. M028 fixes the URL/href and the bell's link target; the page implementation (list, mark-as-read, etc.) is owned by M29.
- Q: Where does an employee log out from on mobile (no sidebar)? → A: From the Profile page. M028 ships a reusable `LogoutButton` in `components/portal/auth/`; M31 places it on the Profile page. The BottomNav stays at 5 tabs and the TopNav avatar continues to navigate straight to `/portal/profile`. The desktop `PortalSidebar` reuses the same `LogoutButton` at its bottom.
- Q: Where does an authenticated employee switch language (AR ↔ EN) after login? → A: A compact locale toggle in `PortalTopNav`, placed before the notification bell (logical `me-2`). Visible on every authenticated portal screen. Auth pages keep their existing top-corner switcher; M28 ships a single shared `<LocaleSwitcher />` component used by both.
- Q: What does the TopNav/Sidebar render when `avatarUrl` is null (the common day-one state)? → A: An initials avatar — the first letter of `name` (Unicode-safe so both Latin and Arabic scripts work) on a `bg-muted text-foreground` circle. Implemented once as a shared `<EmployeeAvatar employee={…} size={…} />` in `components/portal/layout/`, reused in both `PortalTopNav` and `PortalSidebar`. When `avatarUrl` is non-null, the same component renders `next/image` instead.

### Session 2026-05-11 (post-analyze remediations)

- Q: AC8 originally read "Throttle limit shows countdown timer on too many attempts" but `ForgotPasswordForm` is built to render the API's `tooManyAttempts` toast with a server-interpolated `{seconds}` value, not a live ticking countdown. How should this be reconciled? → A: Soften the acceptance criterion to match the implementation — display the API's translated 429 message (with embedded seconds value) via a toast; no client-side countdown. (Flagged as A1 in `/speckit-analyze` 2026-05-11.)
- Q: Spec JSON examples use snake_case (`employee_id`, `avatar_url`, `unread_count`) but the wire format and `@hrm/types` use camelCase. Which is authoritative? → A: Mixed — backends are not uniform. The `/employee/profile` response is camelCase (matches `@hrm/types EmployeeProfile`: `employeeId`, `avatarUrl`). The `/employee/notifications/unread-count` response is **snake_case** (`unread_count`) because that controller does not pass its payload through the camelCase serializer used elsewhere. Spec normalized accordingly: `employeeId` + `avatarUrl` for profile, `unread_count` for notifications. (I1; corrected after PR #36 review.)
- Q: Spec used `password_confirmation` for the reset-password payload but `ResetPasswordSchema` in `@hrm/dto` is `passwordConfirmation`. Which is authoritative? → A: `passwordConfirmation` (camelCase) per the shipped schema. Spec text normalized. (I2.)

---

## Scope

### In scope
- Employee login page (`/portal/login`) with email + password form
- Forgot password page (`/portal/forgot-password`) with email input
- Reset password page (`/portal/reset-password`) with token validation and new password form
- Portal layout with BottomNav (mobile) and Sidebar (desktop)
- TopNav with employee name, avatar, notification bell with unread badge
- BottomNav with 5 tabs: Home, Attendance, Requests, Documents, Profile
- Desktop sidebar with same 5 navigation items
- Auth middleware integration for portal routes (checks `hrm_access_token` cookie)
- Logout functionality (clears cookie, redirects to login)
- Translation keys for all portal shell UI text
- RTL support with logical CSS properties

### Out of scope
- Backend API endpoints (built in M02)
- HR Dashboard layout (M19)
- Page content for any portal route
- Push notification subscription
- Biometric login
- Employee registration (employees are created by HR admins)

---

## Database Tables

_No database tables -- this is a frontend-only module._

---

## API Endpoints (Consumed)

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/auth/employee/login` | Authenticate employee |
| POST | `/api/v1/auth/refresh` | Refresh access token |
| POST | `/api/v1/auth/logout` | Clear cookies, revoke token |
| POST | `/api/v1/auth/employee/forgot-password` | Send password reset email |
| POST | `/api/v1/auth/employee/reset-password` | Reset password with token |
| GET | `/api/v1/employee/profile` | Get current employee profile |
| GET | `/api/v1/employee/notifications/unread-count` | Get unread notification count |

---

## Resource Shapes (Expected from API)

### Login Response

```json
{
  "status": true,
  "message": "Login successful",
  "data": {
    "id": "uuid",
    "employeeId": "EMP005",
    "name": "Ahmed Essam",
    "email": "ahmed@company.com",
    "department": { "id": "uuid", "name": "Engineering" },
    "position": { "id": "uuid", "name": "Senior Developer" },
    "avatarUrl": "https://..."
  }
}
```

### Unread Count Response

```json
{
  "status": true,
  "data": {
    "unread_count": 3
  }
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Employee Login | `app/[locale]/portal/(auth)/login/page.tsx` | `PortalLoginForm` |
| Forgot Password | `app/[locale]/portal/(auth)/forgot-password/page.tsx` | `ForgotPasswordForm` |
| Reset Password | `app/[locale]/portal/(auth)/reset-password/page.tsx` | `ResetPasswordForm` |
| Portal Layout | `app/[locale]/portal/(portal)/layout.tsx` | `PortalTopNav`, `PortalBottomNav`, `PortalSidebar` |

---

## Component Specifications

### PortalLoginForm.tsx (`components/portal/auth/PortalLoginForm.tsx`)
- React Hook Form with Zod schema validation
- Fields: email (email input, required), password (password input, required, show/hide toggle)
- "Forgot Password?" link below password field
- Submit button: full width, "Sign In" label, loading spinner during request
- Error message display for invalid credentials (from API 401 response)
- Locale switcher (AR/EN) in top corner — imports the shared `LocaleSwitcher.tsx` from `components/portal/layout/`
- Minimum touch target size: 44px for all interactive elements
- On success: API sets `hrm_access_token` httpOnly cookie, redirect to `/portal`

### ForgotPasswordForm.tsx (`components/portal/auth/ForgotPasswordForm.tsx`)
- React Hook Form with Zod validation
- Fields: email (email input, required)
- Submit button: "Send Reset Link"
- Success state: shows confirmation message "Check your email for reset instructions"
- Back to login link
- Throttle display: on 429, render the API's translated `tooManyAttempts` message verbatim via `pushToast({ variant: 'warning', ... })`. The `{seconds}` value is interpolated server-side; no client-side ticking countdown.

### ResetPasswordForm.tsx (`components/portal/auth/ResetPasswordForm.tsx`)
- Reads `token` from URL query params
- React Hook Form with Zod validation
- Fields: password (min 8 chars, show/hide toggle), passwordConfirmation (must match)
- Submit button: "Reset Password"
- On success: redirects to login with success message
- Invalid/expired token: shows error with "Request New Link" button

### LogoutButton.tsx (`components/portal/auth/LogoutButton.tsx`)
- Reusable client component. Variants: `default` (large, used on the Profile page in M31) and `sidebar` (used at the bottom of `PortalSidebar`)
- Uses `usePortalLogout()` mutation
- On click: calls the mutation; on success, calls `usePortalAuthStore.getState().clear()` and `queryClient.clear()`, then `router.replace('/portal/login')`
- Shows a confirm dialog before logging out (`portal.auth.logoutConfirm` translation key)
- Label: `portal.nav.logout` (existing key)

### PortalShellClient.tsx (`components/portal/layout/PortalShellClient.tsx`)
- Client component (`'use client'`) — hydration boundary between the RSC layout and the rest of the shell
- Props: `{ employee: EmployeeProfile; children: React.ReactNode }`
- On mount (and whenever `employee` changes), calls `usePortalAuthStore.getState().setEmployee(employee)`
- Renders `{children}` directly; does not own any visual chrome

### PortalTopNav.tsx (`components/portal/layout/PortalTopNav.tsx`)
- Sticky top bar, height 56px
- Left side: company logo (from settings) or app name
- Right side (in order, using logical spacing): `<LocaleSwitcher />`, notification bell icon with unread count badge (red circle), `<EmployeeAvatar size={32} />`
- Notification bell: `<Link href="/portal/notifications">` — route is rendered by M29; not part of the 5 BottomNav tabs
- Avatar: tapping navigates to `/portal/profile`
- Reads current employee (name, `avatarUrl`) from `usePortalAuthStore` — does NOT call `usePortalProfile()` (the RSC layout already provided the data)
- Unread count fetched via `GET /api/v1/employee/notifications/unread-count` with TanStack Query (refetchInterval: 60s)
- Badge hidden when count is 0

### EmployeeAvatar.tsx (`components/portal/layout/EmployeeAvatar.tsx`)
- Props: `{ employee: Pick<EmployeeProfile, 'name' | 'avatarUrl'>; size: 32 | 40 | 64; className?: string }`
- When `avatarUrl` is non-null → renders `<Image src={avatarUrl} alt={employee.name} />` (Next.js `next/image`), circular, with `sizes` matching the requested px
- When `avatarUrl` is null → renders a circle with `bg-muted text-foreground` and the first Unicode grapheme of `employee.name` (use `Array.from(name)[0]?.toUpperCase() ?? ''` so Arabic glyphs render correctly), centred, font-size scaling with the circle
- Used by `PortalTopNav` (size 32), `PortalSidebar` (size 40), and any future portal screen that needs the same chip

### LocaleSwitcher.tsx (`components/portal/layout/LocaleSwitcher.tsx`)
- Client component (`'use client'`)
- Renders the inactive locale's label as a tappable target: in `en` shows "العربية"; in `ar` shows "EN"
- Uses `useRouter` + `usePathname` from `@/i18n/navigation` to `router.replace(pathname, { locale: next })`
- Touch target: `min-h-11 min-w-11` (the same 44px rule the BottomNav follows)
- Reused on the auth pages (login / forgot-password / reset-password) — they import the same component, not a duplicate

### PortalBottomNav.tsx (`components/portal/layout/PortalBottomNav.tsx`)
- Fixed bottom bar, visible only below `lg` breakpoint
- 5 tab items with icons and labels:
  - Home (House icon) -> `/portal`
  - Attendance (Clock icon) -> `/portal/attendance`
  - Requests (FileText icon) -> `/portal/requests`
  - Documents (FolderOpen icon) -> `/portal/documents`
  - Profile (User icon) -> `/portal/profile`
- Active tab: filled icon + accent color label
- Inactive tab: outline icon + muted color label
- Touch targets: minimum 44px height per tab
- Safe area padding for devices with home indicator (env(safe-area-inset-bottom))
- Uses logical CSS properties for horizontal spacing

### PortalSidebar.tsx (`components/portal/layout/PortalSidebar.tsx`)
- Visible only at `lg` breakpoint and above
- Fixed left sidebar (RTL: fixed right), width 240px
- Company logo at top
- Same 5 navigation items as BottomNav with icons and labels
- Active link: accent background, filled icon
- Employee name and `<EmployeeAvatar size={40} />` at bottom above logout — read from `usePortalAuthStore`, not from a client query
- Renders `<LogoutButton variant="compact" />` at the bottom

---

## Auth Middleware Integration

The existing `middleware.ts` (from M18) already handles portal auth:

```ts
// Portal routes: check hrm_access_token cookie
if (pathname.startsWith(`/${locale}/portal`)) {
  const isAuthPage = pathname.includes('/login') || pathname.includes('/forgot-password') || pathname.includes('/reset-password')
  const token = request.cookies.get('hrm_access_token')

  if (!token && !isAuthPage) {
    return NextResponse.redirect(new URL(`/${locale}/portal/login`, request.url))
  }
  if (token && isAuthPage) {
    return NextResponse.redirect(new URL(`/${locale}/portal`, request.url))
  }
}
```

No changes to middleware needed -- this module creates the pages that middleware routes to.

---

## API Client (`lib/api/portal/auth.ts`)

```ts
import { apiFetch } from '../client'

export const portalAuthApi = {
  login: (data: { email: string; password: string }) =>
    apiFetch<DataResponse<EmployeeProfile>>('/auth/employee/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () =>
    apiFetch('/auth/logout', { method: 'POST' }),

  forgotPassword: (data: { email: string }) =>
    apiFetch('/auth/employee/forgot-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resetPassword: (data: { token: string; password: string; passwordConfirmation: string }) =>
    apiFetch('/auth/employee/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}
```

### `lib/api/portal/profile.ts`

```ts
export const portalProfileApi = {
  me: () =>
    apiFetch<DataResponse<EmployeeProfile>>('/employee/profile'),
}
```

### `lib/api/portal/notifications.ts`

```ts
export const portalNotificationsApi = {
  unreadCount: () =>
    apiFetch<DataResponse<{ unread_count: number }>>('/employee/notifications/unread-count'),
}
```

---

## Hooks (`lib/hooks/portal/usePortalAuth.ts`)

```ts
export function usePortalLogin() {
  return useMutation({
    mutationFn: portalAuthApi.login,
  })
}

export function usePortalLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalAuthApi.logout,
    onSuccess: () => queryClient.clear(),
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: portalAuthApi.forgotPassword,
  })
}

export function useResetPassword() {
  return useMutation({
    mutationFn: portalAuthApi.resetPassword,
  })
}
```

### `lib/hooks/portal/usePortalProfile.ts`

> **Note:** the portal shell does **not** call this hook — the `(portal)` layout fetches `/employee/profile` server-side and hydrates `usePortalAuthStore`. This hook is created here for M31 (Profile page), which renders detailed profile content client-side.

```ts
export function usePortalProfile() {
  return useQuery({
    queryKey: ['portal', 'profile'],
    queryFn: portalProfileApi.me,
  })
}
```

### `stores/portalAuth.ts`

```ts
import { create } from 'zustand'
import type { EmployeeProfile } from '@hrm/types'

type PortalAuthState = { employee: EmployeeProfile | null }
type PortalAuthActions = {
  setEmployee: (e: EmployeeProfile) => void
  clear: () => void
}

export const usePortalAuthStore = create<PortalAuthState & PortalAuthActions>()((set) => ({
  employee: null,
  setEmployee: (employee) => set({ employee }),
  clear: () => set({ employee: null }),
}))
```

- Mirrors `stores/auth.ts` (admin) — distinct store because admin and employee are separate user types with different shapes.
- `clear()` is called from the logout mutation's `onSuccess` (alongside `queryClient.clear()`).
- Persisted? No — the cookie is the source of truth; on reload the RSC layout re-fetches and re-hydrates.

### `lib/hooks/portal/useUnreadCount.ts`

```ts
export function useUnreadCount() {
  return useQuery({
    queryKey: ['portal', 'unread-count'],
    queryFn: portalNotificationsApi.unreadCount,
    refetchInterval: 60 * 1000, // poll every 60 seconds
  })
}
```

---

## Translation Keys

```json
{
  "portal": {
    "nav": {
      "home": "Home",
      "attendance": "Attendance",
      "requests": "Requests",
      "documents": "Documents",
      "profile": "Profile",
      "logout": "Logout"
    },
    "auth": {
      "logoutConfirm": "Are you sure you want to log out?",
      "loginTitle": "Employee Portal",
      "loginSubtitle": "Sign in to your account",
      "email": "Email",
      "emailPlaceholder": "your@email.com",
      "password": "Password",
      "showPassword": "Show password",
      "hidePassword": "Hide password",
      "signIn": "Sign In",
      "signingIn": "Signing in...",
      "forgotPassword": "Forgot Password?",
      "invalidCredentials": "Invalid email or password",
      "accountSuspended": "Your account has been suspended. Contact HR.",
      "forgotTitle": "Forgot Password",
      "forgotSubtitle": "Enter your email to receive reset instructions",
      "sendResetLink": "Send Reset Link",
      "sending": "Sending...",
      "resetSent": "Check your email for reset instructions",
      "backToLogin": "Back to Login",
      "tooManyAttempts": "Too many attempts. Try again in {seconds} seconds.",
      "resetTitle": "Reset Password",
      "resetSubtitle": "Enter your new password",
      "newPassword": "New Password",
      "confirmPassword": "Confirm Password",
      "passwordMismatch": "Passwords do not match",
      "passwordMinLength": "Password must be at least 8 characters",
      "resetPassword": "Reset Password",
      "resetting": "Resetting...",
      "resetSuccess": "Password reset successfully. Please sign in.",
      "invalidToken": "This reset link is invalid or has expired.",
      "requestNewLink": "Request New Link"
    },
    "topNav": {
      "notifications": "Notifications"
    }
  }
}
```

---

## Layout Structure

The portal layout is a **React Server Component** that fetches the current employee server-side (no client loading flash, no `useEffect`-style data fetching) and passes it into the `PortalShellClient` hydration boundary.

```tsx
// app/[locale]/portal/(portal)/layout.tsx — Server Component
import { getLocale } from 'next-intl/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { redirect } from '@/i18n/navigation'
import type { EmployeeProfile, DataResponse } from '@hrm/types'
import { PortalShellClient } from '@/components/portal/layout/PortalShellClient'
import { PortalTopNav } from '@/components/portal/layout/PortalTopNav'
import { PortalBottomNav } from '@/components/portal/layout/PortalBottomNav'
import { PortalSidebar } from '@/components/portal/layout/PortalSidebar'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale()

  let employee: EmployeeProfile
  try {
    const res = await apiFetch<DataResponse<EmployeeProfile>>('/employee/profile', {}, locale)
    employee = res.data
  } catch (err) {
    // 401 has already triggered apiFetch's refresh path; if we still failed, send to login.
    if (err instanceof ApiError && err.status === 401) redirect(`/portal/login`)
    throw err
  }

  return (
    <PortalShellClient employee={employee}>
      <div className="flex min-h-screen">
        {/* Desktop sidebar — hidden on mobile */}
        <PortalSidebar className="hidden lg:flex" />

        {/* Main content area */}
        <div className="flex-1 flex flex-col pb-16 lg:pb-0">
          <PortalTopNav />
          <main className="flex-1 p-4 lg:p-6">
            {children}
          </main>
        </div>

        {/* Mobile bottom nav — hidden on desktop */}
        <PortalBottomNav className="lg:hidden" />
      </div>
    </PortalShellClient>
  )
}
```

---

## Files to Create

### Frontend

```
app/[locale]/portal/(auth)/
├── login/
│   └── page.tsx                                # Employee login page
├── forgot-password/
│   └── page.tsx                                # Forgot password page
└── reset-password/
    └── page.tsx                                # Reset password page

app/[locale]/portal/(portal)/
└── layout.tsx                                  # Portal shell layout

components/portal/auth/
├── PortalLoginForm.tsx                         # Login form with email/password
├── ForgotPasswordForm.tsx                      # Email input for password reset
├── ResetPasswordForm.tsx                       # New password + confirmation
└── LogoutButton.tsx                            # Reusable; used by PortalSidebar + M31 Profile page

components/portal/layout/
├── PortalShellClient.tsx                       # 'use client' hydration boundary — seeds usePortalAuthStore
├── PortalTopNav.tsx                            # Top bar with logo, locale switcher, bell, avatar
├── PortalBottomNav.tsx                         # Mobile bottom navigation (5 tabs)
├── PortalSidebar.tsx                           # Desktop sidebar navigation
├── LocaleSwitcher.tsx                          # AR ↔ EN toggle — used by TopNav AND the auth pages
└── EmployeeAvatar.tsx                          # Image-or-initials avatar — used by TopNav AND Sidebar

stores/portalAuth.ts                            # Zustand store for current employee
lib/api/portal/auth.ts                          # Portal auth API client
lib/api/portal/profile.ts                       # Portal profile API client
lib/api/portal/notifications.ts                 # Portal notification API client
lib/hooks/portal/usePortalAuth.ts               # Auth mutation hooks
lib/hooks/portal/usePortalProfile.ts            # Profile query hook (consumed by M31, not by the shell)
lib/hooks/portal/useUnreadCount.ts              # Unread notification count hook
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/ui/Button.tsx` | Submit buttons, nav items |
| `components/ui/Input.tsx` | Form fields |
| `components/ui/Card.tsx` | Auth page card wrappers |
| `components/shared/LoadingSpinner.tsx` | Loading states |
| `middleware.ts` | Already handles portal auth routing |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `EmployeeProfile` type |

---

## Implementation Steps

1. Create `lib/api/portal/auth.ts` with login, logout, forgot/reset password functions
2. Create `lib/api/portal/profile.ts` and `lib/api/portal/notifications.ts`
3. Create `stores/portalAuth.ts` with `employee`, `setEmployee`, `clear`
4. Create `lib/hooks/portal/usePortalAuth.ts` with mutation hooks; `usePortalLogout` calls both `queryClient.clear()` and `usePortalAuthStore.getState().clear()`
5. Create `lib/hooks/portal/usePortalProfile.ts` and `lib/hooks/portal/useUnreadCount.ts`
6. Build `PortalLoginForm.tsx` with email/password, show/hide toggle, and error handling
7. Build `ForgotPasswordForm.tsx` with success state and throttle display
8. Build `ResetPasswordForm.tsx` with token validation and password matching
9. Build `PortalShellClient.tsx` — client component that hydrates `usePortalAuthStore` from the `employee` prop
10. Build `LocaleSwitcher.tsx` (shared by TopNav and auth pages)
11. Build `EmployeeAvatar.tsx` (image-or-initials avatar, shared by TopNav and Sidebar)
12. Build `PortalTopNav.tsx` reading employee from `usePortalAuthStore`; renders `<LocaleSwitcher />` + notification badge + `<EmployeeAvatar size={32} />`
13. Build `PortalBottomNav.tsx` with 5 tabs, active state, and safe area padding
14. Build `LogoutButton.tsx` (reusable; `variant: 'full' | 'compact'`); the M31 Profile page will consume the `full` variant later
15. Build `PortalSidebar.tsx` with same nav items, reading employee + `<EmployeeAvatar size={40} />` from `usePortalAuthStore`; renders `<LogoutButton variant="compact" />` at the bottom
16. Create auth route pages (login, forgot-password, reset-password) — each imports `<LocaleSwitcher />` in the top corner
17. Create portal layout as an **RSC** that fetches `/employee/profile` server-side and wraps children in `PortalShellClient`
18. Add all translation keys to `messages/en.json` and `messages/ar.json`
19. Verify touch targets are minimum 44px on all interactive elements
20. Verify RTL layout, logical CSS properties, and responsive behavior

---

## Acceptance Criteria

- [ ] Login page renders with email and password fields
- [ ] Login form validates email format and required password
- [ ] Password show/hide toggle works
- [ ] Successful login sets httpOnly cookie and redirects to `/portal`
- [ ] Invalid credentials show error message from API
- [ ] Suspended account shows specific suspension message
- [ ] Forgot password page sends reset email and shows confirmation
- [ ] Throttle limit (429 response) displays the API's translated `tooManyAttempts` message — including the embedded `{seconds}` value — via a toast. The seconds value is server-rendered at the moment of the response; no live client-side countdown is required.
- [ ] Reset password page validates token from URL params
- [ ] Reset password validates matching passwords and minimum length
- [ ] Invalid/expired token shows error with "Request New Link" button
- [ ] Portal layout renders with top nav and bottom nav on mobile
- [ ] Portal layout renders with top nav and sidebar on desktop (lg+)
- [ ] Bottom nav shows 5 tabs with correct icons and labels
- [ ] Active tab is highlighted with accent color and filled icon
- [ ] Touch targets on bottom nav are minimum 44px height
- [ ] Safe area padding applied for home indicator devices
- [ ] Top nav shows notification bell with unread count badge
- [ ] Unread badge hidden when count is 0
- [ ] Unread count polls every 60 seconds
- [ ] Avatar in top nav navigates to `/portal/profile`
- [ ] Notification bell in top nav links to `/portal/notifications` (page itself is owned by M29)
- [ ] Logout clears auth state (calls both `queryClient.clear()` and `usePortalAuthStore.clear()`) and redirects to login
- [ ] `LogoutButton` is reused by `PortalSidebar` (desktop, `variant="compact"`) and is exported for M31 to mount on the Profile page (`variant="full"`)
- [ ] Logout triggers a confirmation prompt before clearing state
- [ ] Portal `(portal)/layout.tsx` is an RSC: fetches `/employee/profile` server-side and renders no client loading state for the shell
- [ ] `PortalShellClient` hydrates `usePortalAuthStore` from the `employee` prop on mount
- [ ] `PortalTopNav` and `PortalSidebar` read employee data from `usePortalAuthStore`, not from `usePortalProfile()`
- [ ] `<EmployeeAvatar />` renders the photo when `avatarUrl` is present, and the first Unicode grapheme of `name` on a tinted circle when it is null — verified in both English and Arabic
- [ ] Locale switcher on login page toggles AR/EN
- [ ] `PortalTopNav` renders the same `<LocaleSwitcher />` on every authenticated portal screen and successfully toggles AR ↔ EN (URL locale segment swaps, `dir` flips, RTL applies)
- [ ] All text strings come from `next-intl` translations
- [ ] Both `messages/en.json` and `messages/ar.json` cover every portal string; missing-key check runs in CI
- [ ] API error/success toasts (login, forgot/reset password, etc.) display in the user's locale — the API's translated `message` field is rendered verbatim
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works: sidebar on right, bottom nav items mirror, text alignment correct

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Enhancement | `PortalSidebar` made always-visible (removed `hidden lg:flex` — portal is a full desktop dashboard, not mobile-only). `PortalBottomNav` removed from portal layout. `portalNavItems.ts` cleaned up (removed `bottomNav` flag, flat array). Portal profile API client corrected to return `EmployeeResource` (snake_case) instead of `EmployeeProfile`. `EmployeeAvatar` size 96 added. `lib/api/portal/notifications.ts` extended with `portalListNotifications()` and `portalMarkNotificationRead()` functions + `PortalNotification` type. |
