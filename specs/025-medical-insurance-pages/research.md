# M25 — Phase 0 Research

Outputs feeding the Phase 1 design + contracts. Each item resolves one Phase 0 unknown identified in `plan.md`'s Technical Context.

---

## 1. Endpoint reconciliation against M12 (shipped)

After the ratified Q1 clarification, the M25 frontend data model matches M12 exactly. Confirmed endpoint list and shapes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/admin/medical-records` | Paginated list (`?search`, `?employee_id`, `?insurance_status`, `?insurance_relation`, `?sort_by`, `?sort_order`, `?page`, `?limit`) |
| POST | `/api/v1/admin/medical-records` | Create |
| GET | `/api/v1/admin/medical-records/:id` | Detail |
| PATCH | `/api/v1/admin/medical-records/:id` | Update (cannot change `employee_id`) |
| DELETE | `/api/v1/admin/medical-records/:id` | Hard delete |
| GET | `/api/v1/admin/medical-records/employee/:employeeId` | Array of all records for an employee (self + dependents) |

Resource shape from `@hrm/types/medical-record` (verify exact name at task time — likely `MedicalRecord` and/or `MedicalRecordResource`): `id`, `employee` (`{ id, name, employee_id }`), `insurance_status` (`not_applicable | pending | done`), `insurance_relation` (`self | spouse | child | parent`), `insurance_number?: string`, `annual_cost: number`, `monthly_cost: number`, `activation_date?: string`, `deactivation_date?: string`, `notes?: string`, `created_at`, `updated_at`.

DTO schemas from `@hrm/dto/medical-record`: `CreateMedicalRecordSchema`, `UpdateMedicalRecordSchema`, `MedicalRecordQuerySchema`. The cross-field rule (`deactivation_date >= activation_date`) is enforced via `.refine(...)` in M12's DTO — verify and re-use the same schema in `MedicalRecordForm` rather than re-implementing.

**No M12 gaps found.** Unlike M24 (which discovered two M11 endpoint shape gaps), M25 has zero cross-module backend changes required — M12 was clarified up-front and ships exactly what M25 consumes.

---

## 2. Stat-tile computation strategy

The 5 V2 stat tiles (Total Records, Done, Pending, Not Applicable, Total Annual Cost) must reflect the **whole record set**, not just the current page. The list endpoint paginates (default 15, max 100). Three options:

| # | Approach | Pros | Cons |
|---|---|---|---|
| 1 | Issue a second list call with `?limit=100&page=1..N` and aggregate client-side | No backend change; cached for 5 min | Multiple round-trips for >100 records |
| 2 | Extend M12 list response `meta` with `totalsByStatus` and `totalAnnualCost` aggregates | Single call; accurate | Cross-module edit (Principle III) |
| 3 | Add `GET /api/v1/admin/medical-records/stats` endpoint | Single dedicated call | Cross-module edit; new surface area |

**Decision:** Option 1 for v1. Issue a single high-`limit` call (`?limit=100`) for the stats query keyed `['medical-records', 'stats']`, cached `staleTime: 5 min`. The medical insurance dataset is expected to be < 100 records per deployment for the foreseeable future (1 employee = up to 4 records; a 200-employee company has at most ~200 records but practically ~50 enrolled). If a deployment ever exceeds the threshold, switch to Option 2 — track as **R2** in plan.md.

**Mitigations baked in:**
- Stats call is deduplicated with the list call when filters are empty (TanStack Query keys are distinct, but the result set overlaps — acceptable).
- Stats hook fires only when the page mounts; chip-row counts update from the same cache.

---

## 3. Currency formatting source

`formatCurrency(amount, locale, currency = 'EGP')` already exists at `apps/web/lib/format.ts:11`. Default is `'EGP'`. M14 Settings module's `currency_code` field is **not yet wired through to the frontend** — verified by reading `lib/format.ts` (no settings import) and the apps/web rules ("EGP currency" is called out as a HRM-specific decision in `apps/web/CLAUDE.md`).

**Decision:** Use `formatCurrency(amount, locale, currencyCode)` everywhere costs render. Currency code resolution:

```ts
const currencyCode = useSettings()?.currency_code ?? 'EGP';
```

If `useSettings()` doesn't exist in the codebase yet at task time, fall back to hardcoded `'EGP'` matching M21 / M24 precedent (recorded in M24's R1). Track as **R3** in plan.md. The exact resolution mechanism is documented in `quickstart.md` so the implementer can verify in one step.

Used in:
- `MedicalRecordTable` — Annual Cost / Monthly Cost columns.
- `MedicalRecordStats` — Total Annual Cost tile + monthly-equivalent sub-line.
- `MedicalRecordForm` — number-input on-blur preview (raw entry, currency hint only).

---

## 4. V2 design system styling — port vs compose

The V2 reference (`hrm-platform-design-system-handoff/project/preview/dashboard-v2/EmployeesV2.jsx`) uses HTML/CSS class names like `.toolbar-v2`, `.chip-row`, `.emp-stats`, `.emp-stat-card`, `.data-table-v2`, `.cell-emp`, `.table-footer`, `.page-header`, `.filter-chip`. None of these classes exist in `apps/web/`. The `apps/web/.claude/rules/styling.md` and `design-system.md` rules forbid:

- Adding raw CSS class names (Tailwind-first).
- New shadcn primitives in `components/ui/` (existing ones only).
- CSS modules.

**Decision:** Treat V2 as a **layout pattern**, not a CSS port. Each V2 visual element is realized as a Tailwind utility composition on existing shadcn primitives:

| V2 reference element | M25 realization |
|---|---|
| `.page-header` (title + subtitle + actions row) | `<div class="flex items-baseline justify-between">` with `<h1 class="text-2xl font-semibold">` + `<p class="text-muted-foreground">` + `<div class="flex gap-2">` of `Button` |
| `.emp-stats` grid + `.emp-stat-card` | `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">` of shadcn `Card` with custom inner layout (icon left, label + value + sub right) |
| `.chip-row` + `.filter-chip` | `<div class="flex flex-wrap gap-2 overflow-x-auto">` of shadcn `Button variant="outline"` with `Badge` count, `aria-pressed` for selection |
| `.toolbar-v2` (search + sort segmented + filters + export) | `<div class="flex flex-col sm:flex-row gap-3 p-4">` containing `SearchInput` (existing shared) + a segmented sort group (`Button` row with active variant) + `Button variant="outline" icon` + `Button variant="ghost" icon` |
| `.data-table-v2` + `.cell-emp` | Existing `DataTable` shared component with column renderers — Employee column uses `<div class="flex items-center gap-3">` of shadcn `Avatar` + name `<div>` + `<div class="text-xs text-muted-foreground">` (employee_id sub-line) |
| `.table-footer` | `<div class="flex items-center justify-between p-4">` with caption + existing `Pagination` |
| Mobile card grid (`<760px`) | `<div class="grid grid-cols-1 gap-3 md:hidden">` of `MedicalRecordMobileCard` (custom) — desktop table hidden via `hidden md:block` on the table wrapper |

This is a layout-pattern adoption, not a CSS-class port. Tokens (color, type, spacing) come exclusively from `app/globals.css` (shadcn variables). **No `.toolbar-v2` strings appear anywhere in the M25 source.** Tracked as **R1** in plan.md so reviewers know this divergence from the literal V2 HTML is intentional and rule-mandated.

---

## 5. Existing patterns — inventory + reuse

Verified at plan time inside `apps/web/`:

| Asset | Path | Reuse in M25 |
|---|---|---|
| `apiFetch`, `API_BASE`, `ApiError` | `lib/api/client.ts` | All hooks; the only HTTP entry point per `api-client.md` |
| `formatCurrency`, `formatNumber` | `lib/format.ts` | Cost cells, stat tile, form preview |
| `formatDate`, `formatDateTime` | `lib/date.ts` | activation_date / deactivation_date columns |
| `cn` | `lib/utils.ts` | Every component |
| `useAuthStore` | `stores/auth.ts` | (Read-only — no permission gating per spec Q5) |
| `useUIStore.pushToast` | `stores/ui.ts` | Every mutation hook (success / error toasts) |
| `DataTable` | `components/shared/DataTable.tsx` | Base for desktop `MedicalRecordTable` |
| `StatusBadge` | `components/shared/StatusBadge.tsx` | Insurance status pills (extend statuses with the M25 set) |
| `ConfirmDialog` | `components/shared/ConfirmDialog.tsx` | Delete confirmation |
| `Pagination` | `components/shared/Pagination.tsx` | `.table-footer` pagination |
| `SearchInput` | `components/shared/SearchInput.tsx` | Toolbar debounced search |
| `EmptyState`, `LoadingSpinner` | `components/shared/*` | List loading + empty states |
| `ComboboxField`, `DatePickerField`, `SelectWithError` | `components/shared/*` | RHF-bound form fields (verify match at task time) |
| shadcn `Card`, `Button`, `Dialog`, `DropdownMenu`, `Avatar`, `Badge`, `Input`, `Label`, `Textarea`, `Select`, `Calendar`, `Popover`, `Skeleton`, `Tooltip` | `components/ui/*` | Composed throughout — **no new primitives installed** per `design-system.md` |
| Locale-aware `Link`, `useRouter`, `usePathname` | `i18n/navigation.ts` | Any in-app navigation |

---

## 6. EmployeeSelect — third caller, extraction decision

Two existing employee combobox components:

- `components/dashboard/attendance/EmployeeFilterCombobox.tsx` (M21 — popover + Command typeahead, multi-purpose)
- `components/dashboard/assets/EmployeeSelect.tsx` (M24 — single-select for asset assignment / form)

M25 needs a single-select employee picker for `MedicalRecordForm.employee_id`. Per the design-system rule of three (`design-system.md`: "If a pattern appears 3+ times across features, extract it. Two is coincidence; three is a pattern."), this is the third caller for the same single-select pattern.

**Decision:** Extract `components/dashboard/assets/EmployeeSelect.tsx` to `components/shared/EmployeeSelect.tsx` as part of M25. M24's import path updates from `@/components/dashboard/assets/EmployeeSelect` to `@/components/shared/EmployeeSelect` — single-file edit, no behavior change. **Listed as a Principle-III-exception cross-module edit in plan.md `Cross-Module Edits` section.**

---

## 7. Sidebar nav placement

`components/dashboard/layout/nav-links.ts` owns the M19 sidebar. At plan time, verify whether a `medical-insurance` link already exists (M19's owner may have provisioned it for the dependent feature). If not, add a single line to `nav-links.ts`:

```ts
{ key: 'medical-insurance', href: '/medical-insurance', icon: HeartPulse, label: 'medicalInsurance.title' }
```

This is a **single-file additive edit** to M19 territory, justified as a direct consequence of M25's contract (a route without a nav entry is unreachable from the dashboard shell). Listed under `Cross-Module Edits` in plan.md.

Icon choice: `HeartPulse` from `lucide-react` (medical context, existing dep). Position: after `documents`, before `settings`.

---

## 8. Permission gating — confirmed open

Per spec Q5, `AdminGuard` only — no `usePermission` checks, no permission flag, no role gate. Sidebar entry is unconditional for admin sessions. Documented in spec.md's `## Access Control` section. **No code changes for v1**; future compliance work would layer permissions in via M03 + M12 + M14 updates.

---

## Summary of unresolved items handed to plan.md

| # | Risk | Plan handling |
|---|---|---|
| R1 | V2 design-system divergence vs M24 (M24 chose plain shadcn; M25 chose V2 layout) | Recorded; reviewers should track for future platform-wide V2 migration |
| R2 | Stat-tile aggregation accuracy past 100 records (Option 1 trade-off) | Recorded; switch to Option 2 backend `meta` extension if a deployment grows beyond threshold |
| R3 | Currency code source — M14 may not yet expose `currency_code` field | Recorded; default to `'EGP'` matching M24 precedent until M14 wires it |
| R4 | `EmployeeSelect` extraction touches M24 (single import update) | Recorded as Principle-III-exception cross-module edit |
| R5 | Sidebar nav addition touches M19 (`nav-links.ts`) | Recorded as Principle-III-exception cross-module edit |
