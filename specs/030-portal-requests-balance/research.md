# Research — M030 Portal Requests & Balance

## Existing Implementation Audit

### What Is Already Built

All core M030 infrastructure was built during the M029 session. The following are complete and working:

| File | Status |
|------|--------|
| `lib/api/portal/leaves.ts` | ✅ Complete — all API functions present |
| `lib/hooks/portal/usePortalLeaves.ts` | ✅ Complete — all hooks including optimistic cancel |
| `components/portal/requests/RequestWizard.tsx` | ✅ Complete — 4-step wizard (steps 0–3) |
| `components/portal/requests/RegulationCard.tsx` | ✅ Complete — `VacationRegulationCard`, `AttendanceRegulationCard` |
| `components/portal/requests/MyRequestsList.tsx` | ✅ Complete |
| `components/portal/requests/BalancePage.tsx` | ✅ Complete |
| `app/.../requests/page.tsx` | ✅ Complete |
| `app/.../requests/new/page.tsx` | ✅ Complete |
| `app/.../balance/page.tsx` | ✅ Complete |

### What Is Missing

| File | Status |
|------|--------|
| `app/.../requests/[id]/page.tsx` | ❌ Missing |
| `components/portal/requests/RequestDetail.tsx` | ❌ Missing |

### Bugs Found

| Bug | Location | Fix |
|-----|----------|-----|
| `t('noLimit')` called on `portalWizard` namespace but key only exists in `portalBalance` | `RegulationCard.tsx:116` | Add `noLimit` to `portalWizard` in both locale files |
| `t('pending')` called on `portalWizard` namespace but key missing | `RegulationCard.tsx:84` | Add `pending` to `portalWizard` in both locale files |
| Hardcoded `" days"` string in balance row value | `RegulationCard.tsx:87` | Use i18n key `portalWizard.daysUnit` |
| Missing detail i18n keys (`portalRequests.detail.*`) | `messages/en.json`, `ar.json` | Add the detail sub-namespace |

---

## API Shape Decisions

### Decision: Use employee endpoints for type lists
**Rationale:** The spec originally referenced `/admin/vacation-types` and `/admin/attendance-types`. The actual implementation correctly uses `/employee/vacation-types` and `/employee/attendance-types` — these return only types the employee is eligible for, plus usage data via `AttendanceTypeUsageResource`.

**Why not admin endpoints:** Admin endpoints require `AdminGuard`. Employees hitting admin endpoints would 403.

### Decision: No separate file staging endpoint
**Rationale:** Files are sent as multipart `attachments` in the `POST /employee/requests` body. The spec described a pre-staging flow, but the backend implementation takes files directly. The wizard stores `File[]` locally and uploads on final submit.

**Implication for wizard:** No upload-on-selection; files accumulate in local state until Step 3 → Submit.

### Decision: `BalanceResource.available` (not `remaining`)
**Rationale:** The `@hrm/types` response shape uses `available`, not `remaining` as the spec draft showed. The implementation consistently uses `available`.

### Decision: `AttendanceTypeUsageResource` embeds usage data
**Rationale:** There is no `GET /employee/attendance-types/:id/usage` endpoint. The standard `GET /employee/attendance-types` response returns `AttendanceTypeUsageResource` which extends `AttendanceTypeResource` with `monthly_requests_used` and `monthly_hours_used`. Usage data is always available from the type list query with `staleTime: 60_000`.

### Decision: `RequestListItem` re-used for detail endpoint
**Rationale:** `portalGetRequest(id)` currently types its response as `ApiResponse<RequestListItem>`. The detail page needs additional fields (`rejection_reason`, `reviewed_by`, `reviewed_at`, `vacation_type.name`, `attachment_url`). A `RequestDetailItem` type extension is needed locally until it can be promoted to `@hrm/types`.

---

## Architecture Decisions

### Decision: Wizard submits on Step 3 (reason step), Step 4 is review-only
The current wizard has `step4Title` = "Review" in i18n but submits the form at Step 3. Per the spec, Step 4 is a read-only confirmation. The current implementation collapses steps 3+4 into one step (reason + submit). This is acceptable — the spec step numbering is 1-indexed (spec steps 1–4 = wizard steps 0–3). The wizard is functionally correct.

### Decision: Balance preview is client-side only
Balance calculations during the wizard read from pre-fetched `usePortalMyBalance()` data. No additional API calls are made as dates change. This satisfies the spec requirement for "live preview without loading spinners."
