# M27 — Settings & Analytics Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M14, M15
**Required by:** _(none)_

---

## Spec

The settings and analytics pages for the HR Dashboard. The home route (`/`) serves as the analytics dashboard showing company-wide overview statistics, attendance trends, request breakdowns, and upcoming birthdays. The settings page allows HR admins to configure company information, branding (logos + colors), and regional preferences (timezone, first day of week). All data comes from the V1 admin API endpoints built in M14 (Settings & Branding) and M15 (Analytics). This is a PaaS module -- no plan gating, no feature flags.

---

## Clarifications

### Session 2026-05-11

- Q: Which RBAC permissions guard the Analytics dashboard (`/`) and Settings page (`/settings`)? → A: Settings: `SETTINGS_VIEW` (read) + `SETTINGS_UPDATE` (save/upload/delete). Analytics: any authenticated admin (no permission gate).
- Q: Does branding (logo + primary color) update immediately after save, or require a reload? → A: Reactively re-render from `useSettings()`; dashboard shell subscribes to the `['settings']` query, swaps the sidebar logo, and applies primary color via CSS variable on `<html>` the moment the query is invalidated. No reload.
- Q: How are numbers and dates formatted in charts/stat cards when locale is `ar`? → A: Use `Intl.NumberFormat(locale)` and `Intl.DateTimeFormat(locale)`. AR shows Arabic-Indic numerals (`٠-٩`) and Arabic month names; EN shows Latin numerals and English. Applies to stat cards, chart axes, tooltips, and birthday "in X days" labels.
- Q: What is the scope of regional settings (`timezone`, `first_day_of_week`, `date_format`) consumption in this PR? → A: Persist only. M027 saves the values via the API and uses them locally in this module's own analytics charts and birthday list. It does NOT retrofit existing date displays elsewhere in the app — future modules can consume the values when their owners pick them up.
- Q: What client-side validation does logo upload enforce? → A: Validate size (≤2MB) + MIME (extension AND `file.type` ∈ `image/jpeg`/`image/png`/`image/svg+xml`) before upload. No dimension or aspect-ratio rules. Inline error on rejection; no upload round-trip occurs for invalid files.

---

## Access Control

| Page | Required Permission(s) | Nav Visibility |
|---|---|---|
| Analytics Dashboard (`/`) | Authenticated admin (no specific permission) | Always visible to admins |
| Settings (`/settings`) — view | `SETTINGS_VIEW` | Hide nav entry when missing |
| Settings (`/settings`) — save/upload/delete | `SETTINGS_UPDATE` | Disable save / upload / delete controls when missing |

Permission checks are enforced by the existing API endpoints (M14 / M15); the frontend additionally hides or disables UI affordances based on the cached `useCurrentUser().permissions` to avoid 403s where possible.

---

## Branding Propagation

Branding (logo light/dark + `primary_color`) MUST propagate to the dashboard chrome without a page reload:

- The dashboard shell (`apps/web/components/dashboard/DashboardShellClient` or equivalent) subscribes to `useSettings()` and renders the active logo + primary color from that query result.
- Saving any branding field (`primary_color`, `logo_light`, `logo_dark`) invalidates the `['settings']` query (already specified in the hooks section). The shell re-renders within the next React commit.
- Primary color is applied as a CSS custom property on `<html>` (e.g. `--primary: <hex>`) by a small effect in the shell that runs whenever the settings data changes. Tailwind tokens that reference `--primary` pick up the new value immediately.
- Light vs dark logo selection follows the current theme (system / light / dark) as already handled by the existing theme provider.
- No `router.refresh()` is required for branding changes — UI updates are driven entirely by the cached query result.

---

## Scope

### In scope
- Analytics dashboard (home page) with stat cards, charts, and birthday list
- StatCards: headcount, active today, pending requests, open positions
- AttendanceChart: Recharts LineChart showing attendance rate over last 30 days
- RequestChart: Recharts BarChart showing requests by type/status
- BirthdayList: upcoming birthdays in the next 7 days
- Settings page with company info, branding, and regional settings
- SettingsForm: company name, timezone, first day of week, date format
- LogoUpload: light and dark logo variants with preview and delete
- ColorPicker: preset color palette with custom hex input for primary color
- API client functions for settings and analytics endpoints
- TanStack Query hooks for data fetching and mutations
- Translation keys for all settings and analytics UI text

### Out of scope
- Backend API endpoints (built in M14 and M15)
- Exportable reports (Excel/CSV)
- Department-level analytics breakdowns
- Historical trend comparisons (year-over-year)
- Employee-facing analytics (portal home uses different endpoint)
- Email notification preferences
- Custom settings keys
- Retrofitting existing date displays across the dashboard to consume `timezone`/`first_day_of_week`/`date_format` (each module migrates when its owner picks it up; this PR only consumes the regional settings within M027's own charts and birthday list)

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes API from M14 and M15._

---

## API Endpoints (Consumed)

### Analytics (from M15)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/analytics/overview` | Company-wide dashboard stats |

### Settings (from M14)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/settings` | Get all settings as key-value |
| PUT | `/api/v1/admin/settings` | Bulk update settings |
| POST | `/api/v1/admin/settings/logo` | Upload logo (light or dark) |
| DELETE | `/api/v1/admin/settings/logo/:variant` | Delete logo variant |

---

## Resource Shapes (Expected from API)

### Analytics Overview

```json
{
  "status": true,
  "message": "Analytics overview retrieved",
  "data": {
    "headcount": 87,
    "active_today": 72,
    "absent_today": 15,
    "pending_requests": 8,
    "open_positions": 4,
    "upcoming_birthdays": [
      {
        "id": "uuid",
        "name": "Sara Ahmed",
        "employee_id": "EMP012",
        "date_of_birth": "1995-04-11",
        "days_until": 3
      }
    ],
    "attendance_rate_this_month": 94.2
  }
}
```

### Settings

```json
{
  "company_name": "Acme Corp",
  "logo_light": "uuid-or-url",
  "logo_dark": "uuid-or-url",
  "primary_color": "#3B82F6",
  "timezone": "Asia/Riyadh",
  "first_day_of_week": "sunday",
  "date_format": "DD/MM/YYYY"
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Analytics Dashboard | `app/[locale]/(dashboard)/page.tsx` | `StatCards`, `AttendanceChart`, `RequestChart`, `BirthdayList` |
| Settings | `app/[locale]/(dashboard)/settings/page.tsx` | `SettingsForm`, `LogoUpload`, `ColorPicker` |

---

## Component Specifications

### StatCards.tsx (`components/dashboard/analytics/StatCards.tsx`)
- Grid of 4 stat cards (2x2 on mobile, 4x1 on desktop)
- Each card: icon, label, value, optional trend indicator
- Cards: Total Employees (Users icon), Checked In Today (CheckCircle icon), Pending Requests (Clock icon), Open Positions (Briefcase icon)
- Values fetched from analytics overview endpoint
- Loading state: skeleton pulse animation on each card
- Uses logical CSS: `ps-4 pe-4` for card padding

### AttendanceChart.tsx (`components/dashboard/analytics/AttendanceChart.tsx`)
- Recharts `LineChart` showing attendance rate percentage over 30 days
- X-axis: dates (formatted per locale)
- Y-axis: attendance rate (0-100%)
- Tooltip showing exact date and percentage on hover
- Responsive container that fills parent width
- Title: "Attendance Trend" with month label
- Empty state: "No attendance data available" message
- RTL-aware: chart renders with correct axis direction

### RequestChart.tsx (`components/dashboard/analytics/RequestChart.tsx`)
- Recharts `BarChart` showing request counts grouped by type (vacation, attendance) and status (pending, approved, rejected)
- Stacked bars with color coding per status
- Legend below chart
- Responsive container
- Title: "Request Overview"
- Empty state: "No requests this month" message

### BirthdayList.tsx (`components/dashboard/analytics/BirthdayList.tsx`)
- Card displaying upcoming birthdays in the next 7 days
- Each entry: employee avatar (small), name, date of birth, "in X days" label
- Today's birthdays highlighted with cake icon
- Max 10 entries
- Empty state: "No upcoming birthdays"
- Title: "Upcoming Birthdays"

### SettingsForm.tsx (`components/dashboard/settings/SettingsForm.tsx`)
- React Hook Form with Zod schema validation
- Sections separated by dividers:
  - **Company Information**: company_name (text input)
  - **Branding**: LogoUpload + ColorPicker (inline components)
  - **Regional Settings**: timezone (searchable select from IANA timezone list), first_day_of_week (select: sunday/monday/saturday), date_format (select: DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD)
- Submit button saves all settings in a single PUT request
- Success toast on save
- Dirty state tracking: warn on navigation if unsaved changes

### LogoUpload.tsx (`components/dashboard/settings/LogoUpload.tsx`)
- Two upload zones side by side: "Light Logo" and "Dark Logo"
- Each zone: preview area (if logo exists), upload button, delete button
- Accepts image files only (jpg, jpeg, png, svg), max 2MB
- Client-side validation (pre-upload):
  - File size ≤ 2MB → otherwise inline error `settings.branding.errors.tooLarge`
  - Extension ∈ `.jpg`/`.jpeg`/`.png`/`.svg` AND `file.type` ∈ `image/jpeg`/`image/png`/`image/svg+xml` → otherwise inline error `settings.branding.errors.invalidType`
  - No dimension or aspect-ratio checks — server stores the image as-is and the preview container scales it to fit
  - Invalid files do not trigger a network request
- Upload calls `POST /api/v1/admin/settings/logo` with FormData (variant: 'light' or 'dark')
- Delete calls `DELETE /api/v1/admin/settings/logo/:variant`
- Preview shows current logo with proper background (light bg for light logo, dark bg for dark logo)
- Loading state during upload

### ColorPicker.tsx (`components/dashboard/settings/ColorPicker.tsx`)
- Preset color palette: 8 common brand colors displayed as clickable swatches
- Custom hex input field with `#` prefix and validation (6-char hex)
- Live preview swatch showing selected color
- Selected color indicated with checkmark overlay on swatch
- Presets: #3B82F6, #10B981, #8B5CF6, #F59E0B, #EF4444, #EC4899, #06B6D4, #6366F1

---

## API Client (`lib/api/dashboard/analytics.ts`)

```ts
import { apiFetch } from '../client'

export const analyticsApi = {
  overview: () =>
    apiFetch<DataResponse<AnalyticsOverview>>('/admin/analytics/overview'),
}
```

### `lib/api/dashboard/settings.ts`

```ts
export const settingsApi = {
  get: () =>
    apiFetch<DataResponse<Settings>>('/admin/settings'),

  update: (data: Partial<Settings>) =>
    apiFetch<DataResponse<Settings>>('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  uploadLogo: (variant: 'light' | 'dark', file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('variant', variant)
    return apiFetch<DataResponse<Settings>>('/admin/settings/logo', {
      method: 'POST',
      body: formData,
      headers: {},
    })
  },

  deleteLogo: (variant: 'light' | 'dark') =>
    apiFetch(`/admin/settings/logo/${variant}`, { method: 'DELETE' }),
}
```

---

## Hooks (`lib/hooks/dashboard/useAnalytics.ts`)

```ts
export function useAnalyticsOverview() {
  return useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: analyticsApi.overview,
    refetchInterval: 5 * 60 * 1000, // refresh every 5 minutes
  })
}
```

### `lib/hooks/dashboard/useSettings.ts`

```ts
export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.get,
  })
}

export function useUpdateSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: settingsApi.update,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
  })
}

export function useUploadLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ variant, file }: { variant: 'light' | 'dark'; file: File }) =>
      settingsApi.uploadLogo(variant, file),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
  })
}

export function useDeleteLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: settingsApi.deleteLogo,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
  })
}
```

---

## Translation Keys

```json
{
  "analytics": {
    "title": "Overview",
    "stats": {
      "headcount": "Total Employees",
      "activeToday": "Checked In Today",
      "absentToday": "Absent Today",
      "pendingRequests": "Pending Requests",
      "openPositions": "Open Positions",
      "attendanceRate": "Attendance Rate"
    },
    "attendance": {
      "title": "Attendance Trend",
      "noData": "No attendance data available"
    },
    "requests": {
      "title": "Request Overview",
      "noData": "No requests this month",
      "vacation": "Vacation",
      "attendance": "Attendance",
      "pending": "Pending",
      "approved": "Approved",
      "rejected": "Rejected"
    },
    "birthdays": {
      "title": "Upcoming Birthdays",
      "noBirthdays": "No upcoming birthdays",
      "today": "Today",
      "inDays": "in {count} days"
    }
  },
  "settings": {
    "title": "Settings",
    "saved": "Settings saved successfully",
    "unsavedChanges": "You have unsaved changes. Are you sure you want to leave?",
    "companyInfo": {
      "title": "Company Information",
      "companyName": "Company Name"
    },
    "branding": {
      "title": "Branding",
      "lightLogo": "Light Logo",
      "darkLogo": "Dark Logo",
      "uploadLogo": "Upload Logo",
      "deleteLogo": "Delete Logo",
      "logoHint": "JPG, PNG, or SVG. Max 2MB.",
      "errors": {
        "tooLarge": "File is too large. Maximum size is 2MB.",
        "invalidType": "Invalid file type. Use JPG, PNG, or SVG."
      },
      "primaryColor": "Primary Color",
      "customHex": "Custom Hex",
      "presets": "Presets"
    },
    "regional": {
      "title": "Regional Settings",
      "timezone": "Timezone",
      "selectTimezone": "Select timezone...",
      "firstDayOfWeek": "First Day of Week",
      "dateFormat": "Date Format",
      "days": {
        "sunday": "Sunday",
        "monday": "Monday",
        "saturday": "Saturday"
      }
    },
    "save": "Save Settings"
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/(dashboard)/
├── page.tsx                                    # Analytics dashboard (home)
└── settings/
    └── page.tsx                                # Settings page

components/dashboard/analytics/
├── StatCards.tsx                                # 4-card stat grid
├── AttendanceChart.tsx                          # Recharts LineChart
├── RequestChart.tsx                             # Recharts BarChart
└── BirthdayList.tsx                             # Upcoming birthday card

components/dashboard/settings/
├── SettingsForm.tsx                             # Main settings form
├── LogoUpload.tsx                               # Light + dark logo upload
└── ColorPicker.tsx                              # Preset palette + custom hex

lib/api/dashboard/analytics.ts                  # Analytics API client
lib/api/dashboard/settings.ts                   # Settings API client
lib/hooks/dashboard/useAnalytics.ts             # Analytics query hooks
lib/hooks/dashboard/useSettings.ts              # Settings query/mutation hooks
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/ui/Card.tsx` | Stat cards and birthday list wrapper |
| `components/ui/Input.tsx` | Form fields in settings |
| `components/ui/Select.tsx` | Timezone, first day of week, date format |
| `components/ui/Button.tsx` | Save button, upload buttons |
| `components/ui/Separator.tsx` | Section dividers in settings |
| `components/shared/LoadingSpinner.tsx` | Loading states for charts |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `AnalyticsOverview`, `Settings` types |

---

## Implementation Steps

1. Create `lib/api/dashboard/analytics.ts` with overview endpoint
2. Create `lib/api/dashboard/settings.ts` with settings CRUD + logo upload
3. Create `lib/hooks/dashboard/useAnalytics.ts` with auto-refresh query
4. Create `lib/hooks/dashboard/useSettings.ts` with query and mutation hooks
5. Build `StatCards.tsx` with 4-card grid and loading skeletons
6. Build `AttendanceChart.tsx` with Recharts LineChart and responsive container
7. Build `RequestChart.tsx` with Recharts BarChart and legend
8. Build `BirthdayList.tsx` with avatar, name, and days-until display
9. Build `SettingsForm.tsx` with all sections and dirty state tracking
10. Build `LogoUpload.tsx` with dual upload zones and preview
11. Build `ColorPicker.tsx` with preset palette and custom hex input
12. Create analytics dashboard page composing all chart components
13. Create settings page composing form components
14. Add all translation keys to `messages/en.json` and `messages/ar.json`
15. Verify charts render correctly in RTL mode
16. Verify responsive behavior at 375px width

---

## Acceptance Criteria

- [ ] Analytics dashboard loads and displays 4 stat cards with correct values
- [ ] Stat cards show loading skeletons while data is fetching
- [ ] Attendance chart displays 30-day trend as a line chart
- [ ] Attendance chart tooltip shows date and percentage on hover
- [ ] Request chart displays grouped bars by type and status
- [ ] Birthday list shows employees with birthdays in next 7 days
- [ ] Birthday list highlights today's birthdays with special indicator
- [ ] Analytics data auto-refreshes every 5 minutes
- [ ] Empty states display appropriate messages for each chart section
- [ ] Settings page loads current settings and populates form fields
- [ ] Company name field updates on save
- [ ] Light logo upload zone accepts images, shows preview, and saves
- [ ] Dark logo upload zone works independently from light logo
- [ ] Files over 2MB are rejected client-side with an inline error and never trigger an upload request
- [ ] Files with invalid MIME or extension (anything outside jpg/png/svg) are rejected client-side with an inline error
- [ ] Logo delete removes the logo and clears the preview
- [ ] Color picker preset swatches select color on click with checkmark
- [ ] Custom hex input validates format and updates live preview
- [ ] Timezone select is searchable with IANA timezone list
- [ ] First day of week select offers Sunday, Monday, Saturday options
- [ ] Date format select offers DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD
- [ ] Settings save triggers success toast
- [ ] Unsaved changes warning appears when navigating away with dirty form
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] Charts render correctly in RTL mode (axis direction)
- [ ] Numbers in stat cards and chart axes render with Arabic-Indic numerals (`٠-٩`) when locale is `ar`, Latin numerals when locale is `en` (via `Intl.NumberFormat(locale)`)
- [ ] Dates in chart tooltips, X-axis labels, and birthday "in X days" labels use Arabic month names when locale is `ar`, English when locale is `en` (via `Intl.DateTimeFormat(locale)`)
- [ ] Birthday `days_until` and stat card values format with the active locale (e.g. `٣ أيام` vs `3 days`)
- [ ] Mobile responsive at 375px width (stat cards stack 2x2, charts full width)

---

## Log

| Date | Event | Notes |
|---|---|---|
