# M19 — HR Dashboard Shell

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M18
**Required by:** M20, M21, M22, M23, M24, M25, M26, M27

---

## Spec

The layout wrapper for all HR admin routes. This is a desktop-first shell with a collapsible sidebar, sticky top navigation bar, dynamic breadcrumbs, and a responsive mobile drawer. All `(dashboard)` route group pages render inside this shell. The sidebar provides navigation to all HR modules; the top nav shows breadcrumbs, locale switcher, notification bell, and user menu dropdown.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO feature flags, NO plan gates. All navigation links are always visible — no lock icons or gating indicators. The backend is NestJS at `/api/v1/`. Auth uses JWT httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`).

---

## Scope

### In scope

- `app/[locale]/(dashboard)/layout.tsx` — the dashboard shell layout component
- `Sidebar.tsx` — collapsible sidebar (256px expanded / 64px collapsed) with navigation links and active state highlighting
- `TopNav.tsx` — sticky top bar with mobile menu trigger, breadcrumbs, locale switcher, notification bell, and user menu
- `BreadcrumbNav.tsx` — dynamic breadcrumbs auto-generated from route segments, translated via `next-intl`
- `MobileSidebar.tsx` — responsive sheet drawer for viewports below `lg` breakpoint
- `UserMenu.tsx` — dropdown with user avatar, name, profile link, and logout action
- `LocaleSwitcher.tsx` — toggle between Arabic and English with page reload preserving current path
- Sidebar collapse/expand state persisted in `localStorage`
- All visible text via `next-intl` `t()` — zero hardcoded strings
- `sonner` toast library + Zustand `useUIStore` (`stores/ui.ts`) established here for use by M20–M27; `<Toaster />` mounted in `app/[locale]/layout.tsx`

### Out of scope

- API data fetching (shell is layout-only, no data calls except user profile from cookie/context)
- Employee Portal layout (M28)
- Page content for any dashboard route
- Authentication pages (login is a separate route group)
- Notification dropdown content (M26)

---

## Routes

| Route | Description |
|---|---|
| `app/[locale]/(dashboard)/layout.tsx` | Shell layout wrapping all dashboard child routes |

This module defines no navigable pages — it provides the layout shell that all M20-M27 pages render inside.

---

## Key Components

### Sidebar (`components/dashboard/layout/Sidebar.tsx`)

Fixed sidebar positioned on the inline-start side (left in LTR, right in RTL).

**Props:**
- `className?: string` — for responsive visibility (`hidden lg:flex`)

**Behavior:**
- Width: 256px expanded, 64px collapsed (icon-only mode)
- Logo/brand image at top (full logo expanded, icon-only collapsed)
- 8 navigation links with Lucide icons and translated labels
- Active link highlighted with accent background (`bg-primary/10 text-primary`)
- Collapse toggle button at bottom — persists state to `localStorage` key `sidebar_collapsed`
- All spacing uses logical properties: `ps-4`, `pe-4`, `ms-2`, `me-2`
- Smooth width transition: `transition-all duration-200`

**Navigation Links:**

| Label (i18n key) | Icon (lucide-react) | Route |
|---|---|---|
| `nav.overview` | `LayoutDashboard` | `/[locale]/` |
| `nav.employees` | `Users` | `/[locale]/employees` |
| `nav.attendance` | `Clock` | `/[locale]/attendance` |
| `nav.requests` | `FileText` | `/[locale]/requests` |
| `nav.recruitment` | `Briefcase` | `/[locale]/recruitment/jobs` |
| `nav.assets` | `Package` | `/[locale]/assets` |
| `nav.documents` | `FolderOpen` | `/[locale]/documents` |
| `nav.settings` | `Settings` | `/[locale]/settings` |

**shadcn/ui used:** `Button`, `Tooltip`, `TooltipTrigger`, `TooltipContent`, `Separator`

### SidebarLink (`components/dashboard/layout/SidebarLink.tsx`)

Individual navigation link inside the sidebar.

**Props:**
- `href: string` — the route path
- `icon: LucideIcon` — the Lucide icon component
- `label: string` — translated label text
- `isCollapsed: boolean` — controls icon-only mode
- `isActive: boolean` — highlights when current route matches

**shadcn/ui used:** `Tooltip`, `TooltipTrigger`, `TooltipContent` (for collapsed icon-only state)

### TopNav (`components/dashboard/layout/TopNav.tsx`)

Sticky top bar spanning the main content area (does not overlap sidebar).

**Layout:**
- Height: 64px, sticky top
- Start side: mobile menu button (visible below `lg` breakpoint) + `BreadcrumbNav`
- End side: `LocaleSwitcher`, notification bell icon button, `UserMenu` dropdown
- Border bottom for visual separation

**shadcn/ui used:** `Button`

### BreadcrumbNav (`components/dashboard/layout/BreadcrumbNav.tsx`)

Auto-generates breadcrumbs from the current route pathname segments.

**Behavior:**
- Splits pathname into segments, skipping locale prefix
- Each segment is translated via `t('breadcrumb.{segment}')` with fallback to title-cased segment
- All segments except the last are clickable links
- Last segment (current page) is plain text, not a link
- Separator: `ChevronRight` icon (auto-flips in RTL via logical properties)

**shadcn/ui used:** `Breadcrumb`, `BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbPage`, `BreadcrumbSeparator`

### MobileSidebar (`components/dashboard/layout/MobileSidebar.tsx`)

Sheet-based drawer for mobile viewports.

**Props:**
- `open: boolean`
- `onOpenChange: (open: boolean) => void`

**Behavior:**
- Triggered by hamburger button in `TopNav` (visible below `lg` breakpoint)
- Uses shadcn `Sheet` with `side="left"` (automatically becomes right in RTL via logical CSS)
- Contains same navigation links as `Sidebar` (always in expanded mode)
- Closes on any link click via `onOpenChange(false)`

**shadcn/ui used:** `Sheet`, `SheetContent`, `SheetHeader`, `SheetTitle`

### UserMenu (`components/dashboard/layout/UserMenu.tsx`)

Dropdown menu showing current user info and actions.

**Behavior:**
- Trigger: avatar circle with user initials + chevron down icon
- Dropdown items: user name (non-clickable header), separator, "Profile" link, "Logout" button
- Logout calls `POST /api/v1/auth/logout` (clears cookies), then redirects to `/[locale]/login`

**shadcn/ui used:** `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuLabel`, `DropdownMenuSeparator`, `Avatar`, `AvatarImage`, `AvatarFallback`

### LocaleSwitcher (`components/dashboard/layout/LocaleSwitcher.tsx`)

Toggles between Arabic and English.

**Behavior:**
- Button displaying current locale icon/label (e.g., "EN" or "AR")
- On click: navigates to the same path with the alternate locale prefix
- Uses `useRouter` and `usePathname` from `@/i18n/routing` (next-intl locale-aware wrappers) to construct the target URL — never `next/navigation` directly

**shadcn/ui used:** `Button`

---

## API Consumption (endpoints used)

| Method | Endpoint | Used by | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/logout` | `UserMenu.tsx` | Logout — clears cookies, revokes refresh token |

The shell layout itself does not fetch data. The current user's name and avatar for `UserMenu` are resolved via a **React Server Component** in `app/[locale]/(dashboard)/layout.tsx`: the layout calls `GET /api/v1/auth/me` server-side (passing locale explicitly to `apiFetch`), then passes the resulting user object down as a prop to `TopNav` → `UserMenu`. No client-side token decoding. A fallback refresh path (redirect to login) is handled by `apiFetch`'s 401 logic on the server.

---

## Layout Structure

```tsx
// app/[locale]/(dashboard)/layout.tsx
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar — hidden on mobile */}
      <Sidebar className="hidden lg:flex" />

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TopNav receives user from RSC, manages mobile drawer trigger */}
        <TopNav user={user} onMobileMenuToggle={...} />
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
```

---

## Translation Keys

```json
{
  "nav": {
    "overview": "Overview",
    "employees": "Employees",
    "attendance": "Attendance",
    "requests": "Requests",
    "recruitment": "Recruitment",
    "assets": "Assets",
    "documents": "Documents",
    "settings": "Settings",
    "collapse": "Collapse sidebar",
    "expand": "Expand sidebar",
    "menu": "Menu"
  },
  "topNav": {
    "profile": "Profile",
    "logout": "Logout",
    "logoutSuccess": "Logged out successfully",
    "logoutError": "Logout failed. Please try again.",
    "notifications": "Notifications",
    "switchLanguage": "Switch Language"
  },
  "breadcrumb": {
    "home": "Home",
    "employees": "Employees",
    "new": "New",
    "edit": "Edit",
    "attendance": "Attendance",
    "workPlans": "Work Plans",
    "requests": "Requests",
    "vacationTypes": "Vacation Types",
    "attendanceTypes": "Attendance Types",
    "recruitment": "Recruitment",
    "jobs": "Jobs",
    "applications": "Applications",
    "assets": "Assets",
    "documents": "Documents",
    "settings": "Settings"
  }
}
```

---

## Files to Create

```
components/dashboard/layout/
├── SidebarContext.tsx        # React context for collapse state (isCollapsed, toggle)
├── DashboardShellClient.tsx  # Client boundary: provides SidebarContext, owns mobileOpen state
├── Sidebar.tsx              # Collapsible sidebar with nav links
├── SidebarLink.tsx          # Individual nav link with icon + active state
├── TopNav.tsx               # Top navigation bar
├── BreadcrumbNav.tsx        # Dynamic breadcrumbs from route segments
├── MobileSidebar.tsx        # Sheet-based sidebar drawer for mobile
├── UserMenu.tsx             # Dropdown with profile/logout actions
└── LocaleSwitcher.tsx       # Arabic/English locale toggle

app/[locale]/(dashboard)/
└── layout.tsx               # RSC shell: fetches /auth/me, renders DashboardShellClient

stores/
├── ui.ts                    # Zustand toast queue (for M019+)
└── auth.ts                  # Zustand admin user store (for M020+)
```

---

## Acceptance Criteria

- [ ] Dashboard layout renders with sidebar + top nav + main content area
- [ ] Sidebar displays all 8 navigation links with correct Lucide icons
- [ ] Active route link is visually highlighted with accent background color
- [ ] Sidebar collapses to 64px icon-only mode and expands to 256px
- [ ] Sidebar collapse state persists across page navigations via localStorage
- [ ] Collapsed sidebar shows tooltips on hover for each navigation icon
- [ ] Top nav displays breadcrumbs reflecting the current route path
- [ ] Breadcrumb segments are translated via next-intl (not raw path segments)
- [ ] Last breadcrumb segment is not a link (current page indicator)
- [ ] Locale switcher toggles between Arabic and English, preserving current path
- [ ] User menu dropdown shows user name, profile link, and logout option
- [ ] Logout action calls `/api/v1/auth/logout` and redirects to login page
- [ ] Notification bell icon is present in top nav (placeholder, no dropdown content yet)
- [ ] Mobile viewport (below `lg` breakpoint) hides sidebar and shows hamburger menu
- [ ] Hamburger menu opens MobileSidebar as a Sheet drawer
- [ ] MobileSidebar closes when a navigation link is clicked
- [ ] RTL layout works correctly: sidebar on right side, text direction, spacing all mirror
- [ ] All visible text comes from next-intl translation files — zero hardcoded strings
- [ ] Both `messages/en.json` and `messages/ar.json` cover every shell string; missing-key check runs in CI
- [ ] Logout toast / any API banner is rendered in the active locale (the toast text is the API's translated `message`, not a frontend constant)
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`, never `ml-`/`mr-`/`pl-`/`pr-`)
- [ ] Layout makes exactly two API calls: `GET /auth/me` (RSC, server-side only, for user identity) and `POST /auth/logout` (client-side, on user action) — no other data fetching
- [ ] Content area has `min-w-0` to prevent flex overflow with wide tables

---

## Implementation Notes

- Use `usePathname()` from `next/navigation` for active link detection. Match by `startsWith` for nested routes (e.g., `/employees/123` should highlight the Employees link).
- The `Sheet` component's `side` prop should use `"left"` — in RTL mode, shadcn/ui respects the `dir` attribute on `<html>` and the sheet will appear from the correct side if logical CSS is used.
- For breadcrumb auto-generation, split `pathname.replace(/^\/(en|ar)/, '')` by `/` and filter empty segments.
- The sidebar width transition should use `w-64` / `w-16` with `transition-all duration-200` for smooth animation.
- Store sidebar state in a React context (`SidebarContext`) rather than prop drilling, so deeply nested components can read the collapsed state.

---

## Clarifications

### Session 2026-04-29

- Q: How does `UserMenu` obtain the current user's name and avatar? → A: Option C — RSC in `(dashboard)/layout.tsx` calls `GET /api/v1/auth/me` server-side, passes user object as prop to `TopNav` → `UserMenu`. No client-side JWT decoding. 401 triggers redirect via `apiFetch`.
- Q: How should logout feedback be handled (toast infrastructure)? → A: Install `sonner` + Zustand `useUIStore` as part of M019. All subsequent dashboard modules (M20–M27) consume the same store. Zustand store lives in `stores/ui.ts`; a `<Toaster />` component is mounted in `app/[locale]/layout.tsx`.
- Q: Where do breadcrumbs render — inside `TopNav` or inside `<main>`? → A: Inside `TopNav` only (start side, next to mobile menu trigger). `<main>` stays clean for page content.
- Q: Should `BreadcrumbNav` be a separate component or inlined into `TopNav`? → A: Separate `BreadcrumbNav.tsx` imported into `TopNav` — pathname splitting, segment translation, and link rendering logic stays single-responsibility.
- Q: Which router should `LocaleSwitcher` use? → A: `useRouter` and `usePathname` from `@/i18n/routing` (next-intl locale-aware wrappers), not `next/navigation` directly.

---

## Log

| Date | Event | Notes |
|---|---|---|
