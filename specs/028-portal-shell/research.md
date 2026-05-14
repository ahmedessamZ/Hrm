# Phase 0 Research — M28 Portal Shell

This document captures the five small implementation-level decisions surfaced while planning. The five spec-level ambiguities were resolved earlier in `spec.md → ## Clarifications → Session 2026-05-11` and are not re-litigated here.

---

## R-01 — Locale resolution inside the RSC portal layout

**Decision:** Use `getLocale()` from `next-intl/server`.

**Rationale:** The dashboard layout (`apps/web/app/[locale]/(dashboard)/layout.tsx:11`) already uses `getLocale()` and feeds it to `serverApiFetch(path, options, locale)`. Mirroring that call site keeps both shells uniform and ensures `Accept-Language` reaches the backend.

**Alternatives considered:**
- Read the `locale` route param from `params` in the layout. Works, but `params` is a Promise in Next 15 and adds an `await` for no benefit over `getLocale()` (which is already locale-aware).
- Read `x-locale` from incoming headers (the middleware sets it). Works, but it's an implementation detail of the middleware that other parts of the codebase don't depend on; sticking with `next-intl/server` is more idiomatic.

---

## R-02 — iOS home-indicator safe-area in `PortalBottomNav`

**Decision:** Pad the BottomNav with `env(safe-area-inset-bottom)` using Tailwind's arbitrary-value syntax: `pb-[env(safe-area-inset-bottom)]`. Ensure the global `<meta name="viewport">` includes `viewport-fit=cover` (already present on Next 15's default viewport).

**Rationale:** This is the standard PWA / iOS Safari mechanism. Using Tailwind's arbitrary value keeps the rule co-located with the component instead of needing a global CSS rule.

**Alternatives considered:**
- A custom CSS class in `globals.css` (e.g. `.safe-bottom { padding-bottom: env(safe-area-inset-bottom); }`). Works, but spreads styling across two files for one component.
- Skipping safe-area entirely. Rejected — spec acceptance criterion explicitly requires it.

---

## R-03 — TanStack Query polling for `useUnreadCount` when the tab is backgrounded

**Decision:** `refetchInterval: 60_000, refetchIntervalInBackground: false` (the default for the second flag). The poll pauses when the document is hidden and resumes on focus.

**Rationale:** Spec requires "poll every 60 seconds" but does not require background polling. Keeping the background flag false matches user expectations (no battery drain on minimized portal) and matches TanStack Query v5's default behavior — we are merely being explicit.

**Alternatives considered:**
- `refetchIntervalInBackground: true`. Rejected — drains battery for marginal UX gain; user will see the fresh count the moment they refocus the tab anyway because `refetchOnWindowFocus: true` is the default.
- WebSocket / SSE push. Out of scope (would also require server work in M02).

---

## R-04 — Handling a failed `serverApiFetch` in the RSC layout

**Decision:** Wrap the call in `try` / `catch`. On `ApiError` with `status === 401`, call `redirect` from `next/navigation` (NOT `@/i18n/navigation` — the latter doesn't work inside RSC layouts because it depends on the client `useRouter`). The path passed to `redirect` is locale-prefixed manually: `redirect(\`/${locale}/portal/login\`)`. Re-throw anything else.

**Rationale:** The dashboard layout (`app/[locale]/(dashboard)/layout.tsx:14-16`) uses exactly this pattern. The `apiFetch` client already attempts a silent refresh on 401 — if it still returns 401 from the server-side path (no client document to redirect via `window.location.href`), the layout's catch block is the only place that can re-route the request.

**Alternatives considered:**
- Use `notFound()` instead of `redirect()`. Rejected — would show a 404 to an expired session, not the login page.
- Return a `<RedirectShim>` client component. Adds a React render cycle for what should be a single 302 from the server.

**Note for implementers:** `serverApiFetch` forwards request cookies; if no cookie is present, the API returns 401 immediately — the layout's catch path handles both "no token" and "expired token" with one branch.

---

## R-05 — First-grapheme initial for the avatar fallback (works in Arabic + Latin)

**Decision:** Reuse the existing `getInitials(name)` helper from `apps/web/lib/format.ts` — it already trims and takes the first letter of each of the first two words (returns `?` for empty input). For a single-letter fallback the size 32 avatar will visually use only the first character anyway because of the font-size scaling.

**Rationale:** No need to invent a new helper. The existing function works for Arabic strings because `String.prototype.split(' ')` and `String[0]` both handle BMP-range Arabic glyphs cleanly. Combining marks (rare in user-visible names) are not a concern at MVP.

**Alternatives considered:**
- A new `getFirstGrapheme(name)` using `Intl.Segmenter('und', { granularity: 'grapheme' })`. More correct for combining marks but adds a few KB and an API call most browsers handle differently. Defer to a follow-up if real user names break the simple approach.
- Use `name.charAt(0)`. Same effective behavior as `split`/`[0]` but doesn't trim whitespace; the existing helper does.

---

## Reaffirmed (no further research needed)

| Topic | Source of truth |
|---|---|
| `apiFetch` 401 behavior (silent refresh + portal-aware redirect) | `apps/web/lib/api/client.ts:71-100` |
| Auth pages should NOT render the portal shell | Route group separation: `(auth)/login` is sibling of `(portal)/layout.tsx` |
| Tokens never enter `localStorage` / persisted Zustand | `apps/web/.claude/rules/state-management.md` |
| Logical CSS only | `apps/web/.claude/rules/styling.md` + Constitution Principle VI |
| `Accept-Language` is sent on every request | `apps/web/lib/api/client.ts:60` |
| Shared types live in `@hrm/types` | `apps/web/.claude/rules/architecture.md` |
| Toasts go through `useUIStore.pushToast()`, never `sonner` directly | `apps/web/.claude/rules/state-management.md` |
