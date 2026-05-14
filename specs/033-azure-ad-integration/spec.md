# M33 — Microsoft Azure AD Integration (SSO, User Lifecycle & Off-boarding)

**Feature Branch**: `033-azure-ad-integration`
**Created**: 2026-05-05
**Status**: Draft
**Input**: User description: "i want to create new feature to login using Microsoft SSO as we have accounts on Azure and i want the HR Manager can create new users on Azure using the system and add reporting to for the user and assign licenses to them or remove license from the exist user or even can deactivate and if the user deactivated i want popup open a modal that have 3 checks 1) remove licenses 2) i can reassign the reporting to from the child users that were reporting to the deactivated user to another user 3) i can add sharable mail so when the user is deactivated the mails that send to him to redirect to this sharable mails to users that are exists"

---

## Overview

This module integrates the HRM platform with Microsoft Azure Active Directory (Azure AD / Entra ID) so that the client's existing Microsoft 365 tenant becomes the authoritative identity provider and license/mailbox manager. It delivers two tightly-coupled capabilities:

1. **Single Sign-On (SSO)** — admins and employees authenticate using their Microsoft work accounts.
2. **Azure user lifecycle management from HRM** — the HR Manager can provision Azure users, set their reporting line, assign or remove Microsoft 365 licenses, and deactivate users through a guided off-boarding workflow that bundles license cleanup, direct-report re-parenting, and email forwarding to existing shared mailboxes.

The integration uses Microsoft Graph (delegated for SSO; application-permission for management calls) against the deployment's own tenant. Because the platform is PaaS-style (one deployment per client), there is no multi-tenancy scoping inside the application — each deployment connects to exactly one Azure tenant configured via the existing Settings module.

---

## Clarifications

### Session 2026-05-05

- Q: Should Microsoft SSO replace the existing email/password login, or coexist with it? → A: Coexist — both methods are available on the login screen; the existing email/password login is preserved alongside a "Sign in with Microsoft" button. Either path produces an identical HRM session.
- Q: When HR Manager provisions a new Azure user from inside HRM, does the workflow start from an existing HRM employee, create both records in one step, or support both flows? → A: One-shot atomic creation — a single form creates the HRM employee record AND the Azure user (with manager + licenses) in one transaction; if the Azure side fails after the HRM record is written, the HRM record is rolled back so the two systems do not diverge.
- Q: In the deactivation modal's "Reassign direct reports" step, must HR pick a single replacement manager for all reports, or per-report? → A: Single replacement manager for all direct reports — one picker, applied uniformly. Per-report granularity is explicitly out of scope for v1.
- Q: When the deactivation workflow completes (Azure account disabled), what should happen to the corresponding HRM employee record? → A: Automatically mark the HRM employee as terminated/inactive via M04's employment-status field (no soft-delete). The record remains visible in HR's full list but is excluded from the "active employees" filter; existing leave balances, attendance records, and documents stay accessible for closeout. Deactivation is treated as a single off-boarding event affecting both systems atomically.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in to HRM with Microsoft account (Priority: P1)

As an HR admin or employee with a Microsoft 365 account, I want to sign in to the HRM platform using my Microsoft credentials so that I don't have to remember a separate HRM password and our IT team retains central control of identity.

**Why this priority**: SSO is the entry point; without it none of the management capabilities can be delivered to a client who already manages identity in Azure. It is also the foundation for every authorisation check downstream — the HR Manager who later provisions Azure users must be authenticated themselves.

**Independent Test**: Configure the integration with a real or mock Azure tenant, click "Sign in with Microsoft" on the login page, complete the Microsoft prompt, and verify the user lands on the dashboard with a session that respects their HRM role. Sign out and confirm the session ends in both HRM and Azure (front-channel logout).

**Acceptance Scenarios**:

1. **Given** the integration is configured and the user has a matching active Azure account linked to an HRM employee, **When** they click "Sign in with Microsoft" and complete the Microsoft prompt, **Then** they are signed in to HRM with the role and permissions of their linked employee/admin record.
2. **Given** the user signs in via Microsoft and their Azure email does not match any HRM employee or admin, **When** the OIDC callback returns, **Then** they see an error message (in their UI language) explaining their account is not provisioned in HRM, and no session is created.
3. **Given** the user is already signed in via Microsoft, **When** they click "Sign out", **Then** their HRM session is destroyed and they are signed out of the Microsoft session for this application.
4. **Given** the user's Azure account is disabled (e.g. they were off-boarded), **When** they attempt to sign in, **Then** Microsoft denies the login and HRM displays a clear "account disabled" message in their UI language.
5. **Given** an HR admin sets `Accept-Language: ar`, **When** any SSO error occurs, **Then** the error is rendered in Arabic.

---

### User Story 2 - HR Manager configures the Azure integration (Priority: P1)

As an HR Manager, I want to configure the Azure AD integration (tenant ID, client ID, client secret) in the Settings page and verify it works, so the platform can act on behalf of the company against Microsoft Graph.

**Why this priority**: Every other story in this module depends on a configured tenant. This is foundational like Story 1 but is operational — done once per deployment.

**Independent Test**: Open Settings → Integrations → Microsoft Azure, paste the tenant/client/secret, click "Test connection", and verify a success indicator appears. Re-open the page and confirm the secret is displayed as a mask, never plaintext.

**Acceptance Scenarios**:

1. **Given** HR Manager has the SETTINGS_UPDATE permission, **When** they save Azure tenant ID, client ID, and client secret, **Then** the values are stored, the secret is encrypted at rest using the platform's `ENCRYPTION_KEY`, and the form re-renders with the secret masked as `********`.
2. **Given** valid credentials are saved, **When** HR Manager clicks "Test connection", **Then** the system performs a token-acquisition + minimal Graph call and shows a green "Connected — tenant: <name>" message.
3. **Given** invalid or expired credentials, **When** HR Manager clicks "Test connection", **Then** they see a specific error (auth failure, network error, missing permission scope) — not a generic 500.
4. **Given** an HR admin without SETTINGS_UPDATE, **When** they open the Azure settings page, **Then** the form is read-only and the connection status is visible but the credential fields are hidden.

---

### User Story 3 - Deactivate user with guided off-boarding workflow (Priority: P1)

As an HR Manager who is off-boarding an employee, I want a single confirmation modal that lets me, in one action, (1) remove the user's Microsoft 365 licenses, (2) reassign the user's direct reports to another manager, and (3) forward the user's incoming emails to one or more existing shared mailboxes — so off-boarding is consistent and auditable, and no manual cleanup is forgotten. The same action MUST also mark the HRM employee as terminated so they no longer appear in active employee lists.

**Why this priority**: This is the differentiating workflow the user explicitly described. It bundles three Graph operations that admins would otherwise have to perform across the Microsoft admin centre, the Exchange admin centre, and the Azure portal — collapsing 5–10 minutes of careful clicking into a single auditable step, and atomically syncs the HRM-side state so HR doesn't have to remember a follow-up "terminate employee" action. Tied for P1 because the value of SSO + provisioning is multiplied when off-boarding is also clean.

**Independent Test**: Pick an active linked employee, click "Deactivate", check all three options in the modal, pick replacements, click confirm, and verify (a) the Azure account is disabled, (b) the user's licenses are released to the tenant pool, (c) every direct report's manager attribute now points to the chosen replacement, (d) email sent to the deactivated user's address arrives at the chosen shared mailbox(es) within 1 minute, and (e) the HRM employee record is marked terminated, no longer appears in the default "active employees" list, but their leave history, attendance records, and documents remain accessible to HR.

**Acceptance Scenarios**:

1. **Given** an active linked employee with 3 licenses, 4 direct reports, and a populated mailbox, **When** HR Manager clicks "Deactivate user" and checks all three options, **Then** the modal shows: a list of licenses to be removed, a single "Reassign all 4 direct reports to:" picker with a searchable list of active Azure users, a multi-select list of available shared mailboxes from the tenant, and a destructive "Confirm deactivation" button.
2. **Given** all three options are checked and confirmation is clicked, **When** the workflow executes, **Then** the system performs: (a) email-forwarding configuration, (b) direct-report re-parenting (every direct report's manager attribute is set to the single chosen replacement), (c) license removal, (d) `accountEnabled = false`, in that order, and returns a per-step success/failure report.
3. **Given** any individual step fails (e.g. one direct report's update returns a permission error), **When** the system reports back, **Then** it surfaces which step failed and the user sees which items succeeded so they can retry just the failed items — the workflow does NOT silently swallow partial failures, and successful steps are not rolled back.
4. **Given** HR Manager unchecks all three options and clicks confirm, **When** the workflow runs, **Then** the system only disables the Azure account (no license, manager, or mailbox change is made).
5. **Given** HR Manager unchecks "remove licenses" but checks the other two, **When** the workflow completes, **Then** the user is disabled with all licenses still attached (allowing the mailbox to remain accessible for the forwarding window).
6. **Given** the user has zero direct reports, **When** the modal opens, **Then** the "Reassign direct reports" option is disabled and shows "No direct reports" in muted text.
7. **Given** HR Manager checks "Reassign direct reports" and selects a replacement who is currently disabled in Azure, **When** they try to confirm, **Then** the modal blocks submission and surfaces "Selected replacement is disabled — pick an active user".
8. **Given** the deactivation completes, **When** another HR admin opens the user's HRM activity timeline, **Then** they see a single audit entry summarising the off-boarding (who, when, which options, the chosen replacement manager, the chosen forwarding mailboxes, and success/failure per step).
9. **Given** the user is currently signed in to HRM via SSO when deactivation completes, **When** they next make a request, **Then** their session is invalidated within 60 seconds and they are forced back to login (where Microsoft will deny re-auth).
10. **Given** the deactivation completes, **When** another HR admin opens the default "Active employees" list, **Then** the deactivated user no longer appears; the same admin can switch to the "All employees" or "Terminated" filter and find the record with their full leave history, attendance records, and documents preserved for closeout.
11. **Given** the Azure account is disabled but the HRM-side termination step (5) fails (e.g. database write error), **When** the response is returned, **Then** HR Manager sees "Azure deactivation succeeded but HRM employee state could not be updated" with a one-click "Retry HRM update" button — Azure-side state is NOT reverted.

---

### User Story 4 - HR Manager onboards a new hire (HRM employee + Azure user in one step) (Priority: P2)

As an HR Manager onboarding a new hire, I want a single "Add new employee" form that creates the HRM employee record AND provisions their Azure account (with manager + licenses) in one transaction, so I do not have to fill two separate forms across HRM, Microsoft Entra admin centre, and Microsoft 365 admin centre — and the two systems can never drift out of sync because of a half-finished onboarding.

**Why this priority**: Recurring high-frequency operation (every new hire). P2 because deactivation (P1) is more impactful per occurrence — leaving a deactivated user with active licenses is a compliance/cost risk, while a failed create can be retried.

**Independent Test**: From the Add Employee page, fill the unified form (HRM employee fields + Azure provisioning fields with the "Provision Azure account" toggle ON), submit, then verify both (a) the HRM employee record exists with the new mapping, and (b) the new Azure user exists with the chosen manager + licenses. With the toggle OFF, only the HRM employee should be created.

**Acceptance Scenarios**:

1. **Given** HR Manager opens the "Add Employee" form with the "Provision Azure account" toggle ON, **When** the form loads, **Then** they see HRM fields (department, position, hire date, etc.) plus Azure fields (display name, UPN/email, optional given/surname, manager picker showing existing Azure users, license picker showing SKUs with remaining seats, and a password handling option — auto-generate with force-change-at-next-login OR send Microsoft-managed invite email).
2. **Given** HR Manager selects a license SKU with zero remaining seats, **When** they submit, **Then** the form blocks submission and shows "No seats available — purchase additional licenses or pick a different SKU".
3. **Given** valid input and the toggle ON, **When** the system processes the form, **Then** it (a) creates the HRM employee row, (b) creates the Azure user, (c) sets the manager attribute, (d) assigns the selected licenses, (e) writes the HRM↔Azure mapping, and returns the new UPN + temporary password (if auto-generated) or confirmation that the invite was sent.
4. **Given** the Azure side fails AFTER the HRM employee row has been created (e.g. Microsoft Graph returns a permanent error on user creation), **When** the response is returned, **Then** the system rolls back the HRM employee row so the two systems remain consistent and HR Manager sees a single error message — they are NOT left with a stranded HRM employee.
5. **Given** the Azure user is created but a follow-up step fails (e.g. license assignment returns 429), **When** the response is returned, **Then** the HRM employee + Azure user + mapping are kept (because the Azure user already exists and recreating would conflict), the operator sees which follow-up steps succeeded/failed, and is offered "Retry failed steps" without recreating the user.
6. **Given** HR Manager opens the form with the "Provision Azure account" toggle OFF, **When** they submit, **Then** the system creates only the HRM employee (no Azure call); HR can later open the employee's Azure tab to provision them — see acceptance scenario 7.
7. **Given** an HRM employee already exists without an Azure account (toggle was OFF or import-time), **When** HR opens the employee's Azure tab and clicks "Provision Azure account", **Then** the same Azure provisioning sub-form is shown and on submit creates the Azure user + mapping for the existing HRM employee.
8. **Given** an HR admin without the Azure-management permission opens the form, **Then** the "Provision Azure account" toggle is hidden (or disabled with an explanation), and only HRM-side fields are submittable.

---

### User Story 5 - Manage licenses for an existing user (Priority: P2)

As an HR Manager, I want to view, add, or remove Microsoft 365 licenses for any active Azure user from inside HRM, so license assignments stay in sync with role changes without me leaving the HRM tool.

**Why this priority**: Daily operational task tied directly to license cost. P2 because it is straightforward delta of provisioning (Story 4) but applies to existing users.

**Independent Test**: Open an existing user's Azure tab, see their current licenses, add a new SKU, remove an existing one, and verify the changes appear in Microsoft 365 within a minute.

**Acceptance Scenarios**:

1. **Given** an active linked Azure user with 2 licenses, **When** HR Manager opens their Azure tab, **Then** they see a "Licenses" section with the 2 SKUs and a "Manage licenses" button.
2. **Given** HR Manager clicks "Manage licenses", **When** the dialog opens, **Then** they see a list of all tenant SKUs with checkboxes (currently-assigned ones pre-checked), each showing remaining seats.
3. **Given** the dialog is open, **When** HR Manager checks/unchecks SKUs and clicks save, **Then** the system computes the delta and calls Microsoft Graph `assignLicense` with the correct add/remove arrays.
4. **Given** a license removal would orphan a service the user is actively using (e.g. removing Exchange Online while the user has a mailbox), **When** the operation completes, **Then** the system shows a warning in the success message — but does not block the operation (the HR Manager is the authoritative actor).
5. **Given** the operation fails, **When** the dialog displays the error, **Then** it preserves the user's pending changes so they can retry.

---

### User Story 6 - Update reporting line (manager) for an existing user (Priority: P3)

As an HR Manager, I want to change a user's manager (reporting-to) attribute from inside HRM, so the org chart in Azure stays current as people change teams.

**Why this priority**: Lower frequency than license changes, and users keep functioning even when manager metadata is stale, so this is P3.

**Independent Test**: Open a user's Azure tab, change the manager picker selection, save, and verify the new value appears in Azure AD's org chart.

**Acceptance Scenarios**:

1. **Given** an active linked Azure user with manager A, **When** HR Manager opens "Edit manager" and selects manager B, **Then** the system calls Microsoft Graph `PUT /users/{id}/manager/$ref` and the user record reflects B as their new manager.
2. **Given** HR Manager removes the manager (sets to "no manager"), **When** they save, **Then** the system calls `DELETE /users/{id}/manager/$ref` and the user has no manager attribute.
3. **Given** HR Manager picks a manager who is themselves disabled in Azure, **When** they save, **Then** the system blocks the action with "Selected manager is disabled — pick an active user".
4. **Given** HR Manager picks the user as their own manager (cycle), **When** they save, **Then** the system blocks the action with "User cannot report to themselves".

---

### Edge Cases

- **Tenant configuration missing**: If an HR admin opens any Azure-management page before the integration is configured, the page shows an actionable empty state pointing to Settings (no 500s, no broken UI).
- **Token revoked mid-workflow**: If the stored client secret is rotated or revoked while a workflow is in flight, the system surfaces "Microsoft authentication failed — re-test the connection in Settings" and aborts the workflow before any partial state is written.
- **HRM employee with no Azure account**: If HR triggers any Azure-only action against an unlinked employee, the UI offers "Provision Azure account" instead of the standard action buttons.
- **Azure account with no HRM employee**: If a user signs in via SSO but has no HRM employee/admin record, login is denied with a translated message; an audit entry records the unmatched SSO attempt.
- **Duplicate UPN at provisioning**: If HR tries to provision a user whose UPN already exists in Azure, the form returns a validation error with the existing user's display name, not a 409 surfaced from Graph.
- **Manager change creates a cycle in deactivation**: If during direct-report reassignment the chosen replacement is themselves a direct report of the user being deactivated, the modal blocks the selection and surfaces "Cannot pick a user who is being re-parented".
- **Mail forwarding to a mailbox that no longer exists**: If a previously-listed shared mailbox is deleted between modal-open and confirm, the system surfaces "Selected mailbox no longer exists" and lets the admin retry without losing the rest of their selection.
- **Licenses removed but mailbox still needed for forwarding**: If "remove licenses" and "forward email" are both checked, the system warns that removing the Exchange Online license may break forwarding after the grace period and recommends keeping the Exchange license OR converting to a shared mailbox manually.
- **Concurrent deactivation**: If two HR admins open the deactivation modal for the same user, the second one to confirm sees "User is already deactivated".
- **HRM employment-status update fails after Azure is disabled**: The Azure account is locked but the HRM employee row could not be updated (DB error, validation failure). The system surfaces the partial success and offers a one-click retry; on retry only the failed step runs — Azure-side state is left as-is so the user can never sign back in.
- **Re-activating a terminated user**: Re-enabling a terminated HRM employee + Azure user is explicitly out of scope for v1. If a previously deactivated user needs to return, HR provisions them as a new user (new Azure account, new HRM record, link or migrate historical data manually).
- **Throttling from Microsoft Graph**: When Graph returns 429, the system retries with the suggested `Retry-After` and reports progress to the UI; bulk operations (e.g. re-parenting many direct reports) handle 429 individually so a single throttle does not fail the whole workflow.
- **RTL UI in modals**: Both Arabic and English versions of the deactivation modal must render correctly with logical CSS properties; the destructive "Confirm" button stays at the trailing edge in both LTR and RTL.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Configuration & Connection

- **FR-001**: HR Manager with the appropriate permission MUST be able to store Azure AD configuration (tenant ID, client ID, client secret, optional sign-in/sign-out redirect URIs) via the Settings module (M14).
- **FR-002**: The client secret MUST be encrypted at rest using AES-256-GCM with the platform's `ENCRYPTION_KEY` env var (same mechanism already used for the Jira API token in M17).
- **FR-003**: GET endpoints MUST never return the client secret in plaintext or ciphertext — they MUST return a fixed mask (`********`) when set or `null` when unset, mirroring the M17 convention.
- **FR-004**: HR Manager MUST be able to perform a "test connection" action that acquires a token and makes a minimal Graph call against the configured tenant; the action MUST report a specific failure reason on error (auth, network, scope, throttle).
- **FR-005**: System MUST hold a single Azure tenant per deployment (no multi-tenancy inside the application; consistent with the platform's PaaS architecture).

#### Single Sign-On

- **FR-006**: System MUST support OpenID Connect-based sign-in against the configured Azure tenant for both admins and employees, with the same token shape (httpOnly access + refresh cookies) the platform uses for email/password sessions. SSO MUST coexist with the existing email/password login from M02 — the login screen MUST present both options simultaneously, and a single user account MUST be able to sign in via either method (the resulting HRM session is identical regardless of path).
- **FR-007**: On a successful Microsoft sign-in, the system MUST resolve the Azure user to an HRM admin or employee record via a stored mapping (Azure object id ↔ HRM record); if no mapping exists, the system MUST attempt one-time auto-link by `userPrincipalName` matching the HRM `email`.
- **FR-008**: If neither the explicit mapping nor the email-based fallback matches, the system MUST refuse the login, render a translated "Account not provisioned" error, and write an audit log entry recording the unmatched UPN (NOT the access token).
- **FR-009**: Sign-out MUST destroy the HRM session and redirect to Microsoft's logout endpoint so the Microsoft cookie is also cleared.
- **FR-010**: SSO sessions MUST honour the same access-token TTL and refresh rotation rules as M02; the refresh path MUST NOT re-prompt Microsoft on every refresh.

#### User Provisioning (creation)

- **FR-011**: The HRM "Add Employee" form MUST include a "Provision Azure account" toggle (default ON, disabled if the integration is not configured); when ON, the form MUST present the Azure provisioning sub-form alongside the standard HRM employee fields.
- **FR-012**: The Azure provisioning sub-form MUST collect: display name, UPN/email, optional given/surname, optional usage location (required for license assignment), an initial-password strategy (auto-generate-with-force-change OR Microsoft-managed invite email), the manager (reporting line) selection from existing Azure users, and one or more Microsoft 365 licenses.
- **FR-013**: When the form is submitted with the toggle ON, the system MUST execute creation in this order in a single logical transaction: (1) create the HRM employee row, (2) create the Azure user, (3) set the manager attribute, (4) assign the licenses, (5) write the HRM↔Azure mapping.
- **FR-014**: If step (2) fails (Azure user creation rejected by Microsoft Graph), the system MUST roll back step (1) — the HRM employee row MUST NOT remain — and the operator MUST receive a single error explaining the cause (no stranded HRM employee).
- **FR-015**: If steps (3)–(4) fail after the Azure user has been created, the system MUST keep the HRM employee + Azure user + mapping (recreating would conflict on UPN) and MUST surface a per-step status report; the operator MUST be able to retry only the failed sub-steps without recreating the user.
- **FR-016**: When the toggle is OFF, the system MUST create only the HRM employee record (no Azure call); the employee's Azure tab MUST then offer a "Provision Azure account" action that opens the same Azure provisioning sub-form for the existing HRM employee — supporting the late-binding case (e.g. employee was bulk-imported before they had an Azure account).
- **FR-017**: The license picker MUST display tenant SKUs with each SKU's `prepaidUnits.enabled` and `consumedUnits` so the operator can see remaining seats; SKUs with zero remaining seats MUST be visibly marked unavailable.
- **FR-018**: System MUST validate that the chosen UPN is unique in the tenant before submission (look-ahead check) and surface a friendly conflict error rather than a raw Graph 409.

#### License Management (existing users)

- **FR-019**: HR Manager MUST be able to list the licenses currently assigned to any active linked Azure user.
- **FR-020**: HR Manager MUST be able to assign one or more licenses to an active linked user.
- **FR-021**: HR Manager MUST be able to remove one or more licenses from an active linked user.
- **FR-022**: System MUST compute the delta between desired and current license sets and submit a single `assignLicense` call to Microsoft Graph (one round-trip per user) where possible.
- **FR-023**: System MUST handle partial assignment failures (one SKU added, one rejected) by reporting per-SKU status and preserving the operator's pending edits in the dialog.

#### Manager / Reporting Line (existing users)

- **FR-024**: HR Manager MUST be able to set, change, or unset the manager attribute on any active linked Azure user.
- **FR-025**: System MUST refuse a manager change that creates a direct cycle (user ↔ manager) or self-reference (user is their own manager).
- **FR-026**: System MUST refuse a manager change to a disabled Azure user; surface a translated reason.

#### Deactivation Workflow

- **FR-027**: HR Manager MUST be able to initiate deactivation against any active linked Azure user; the action MUST open a modal with three independent toggles described in FR-028..FR-030.
- **FR-028**: **Option 1 — Remove all licenses.** When checked, the workflow MUST remove every Microsoft 365 license currently assigned to the target user; when unchecked, licenses are left intact.
- **FR-029**: **Option 2 — Reassign direct reports.** When checked, the modal MUST display the count of direct reports (every Azure user whose `manager` attribute currently points at the target user) and require the operator to pick a SINGLE replacement manager from a searchable list of active Azure users; on confirm, the workflow MUST set every direct report's `manager` attribute to that single replacement (per-direct-report selection is explicitly out of scope for v1 per Clarifications Session 2026-05-05). When the option is unchecked, direct reports are left orphaned (no manager attribute change).
- **FR-030**: **Option 3 — Forward email to shared mailbox(es).** When checked, the modal MUST list shared mailboxes available in the tenant (multi-select) and, on confirm, MUST configure email forwarding from the deactivated user's mailbox to the chosen mailbox(es). When unchecked, no forwarding is configured.
- **FR-031**: After the three optional steps run, the workflow MUST disable the Azure user (`accountEnabled = false`) so the user can no longer sign in.
- **FR-032**: After the Azure account is disabled, the system MUST mark the linked HRM employee record as terminated/inactive via M04's employment-status field — the employee record is NOT soft-deleted (`deleted_at` stays null) so leave balances, attendance history, documents, and other historical data remain accessible to HR for closeout. The HRM employee MUST be excluded from the default "active employees" list filter from this point forward.
- **FR-033**: The workflow MUST run the steps in this order: (1) Forward email, (2) Reassign direct reports, (3) Remove licenses, (4) Disable Azure account, (5) Mark HRM employee terminated — so forwarding is in place before licenses (which back the mailbox) are removed, and the HRM-side state change happens last so HR can still see the user as active during the in-flight Azure operations.
- **FR-034**: If step (5) (HRM employee terminate) fails after the Azure account has been disabled, the system MUST surface a clear error indicating "Azure deactivation succeeded but HRM employee state could not be updated" and offer a one-click retry — Azure-side state MUST NOT be reverted (the user is already locked out).
- **FR-035**: The workflow MUST return a per-step success/failure report and MUST NOT attempt to roll back successful steps if a later step fails (off-boarding is intentionally non-transactional — partial progress is preferable to leaving the user enabled).
- **FR-036**: When the deactivation succeeds, the system MUST invalidate any active HRM sessions belonging to the deactivated user within 60 seconds (so a currently-signed-in user is forced back to login on their next request).
- **FR-037**: Deactivation MUST write a single consolidated audit entry to the HRM activity log capturing: actor, target HRM employee + Azure user, timestamp, which options were checked, the chosen replacement manager (if option 2 was used), the chosen forwarding mailboxes (if option 3 was used), the HRM employment-status transition (active → terminated), per-step result, and any error details.

#### HRM ↔ Azure Mapping

- **FR-038**: The system MUST store a 1:1 mapping between each HRM admin/employee record and at most one Azure user (object id + UPN); changes to the linked Azure user's UPN MUST be reflected on next sync or login.
- **FR-039**: If an HRM employee is soft-deleted directly in HRM (outside of the deactivation workflow), the linked Azure user MUST NOT be modified automatically — deactivating the Azure account remains the explicit workflow described in FR-027..FR-037.

#### Authorization

- **FR-040**: All Azure-management endpoints MUST be protected by `AdminGuard` and the appropriate permission check (a new permission set covering Azure user management — granted by default to roles with the existing employee-management permission, but stored as its own permission so clients can scope it independently).
- **FR-041**: SSO endpoints MUST be marked `@Public()` (auth happens via the OIDC callback, not the platform JWT).

#### i18n

- **FR-042**: All user-facing messages produced by this module — controllers, services, exception messages, frontend toasts, modal copy, button labels — MUST be available in both English (`en`) and Arabic (`ar`) per Constitution Principle VI.
- **FR-043**: A new translation namespace (`azure`) MUST exist with matching key sets in both `apps/api/src/i18n/en/azure.json` and `apps/api/src/i18n/ar/azure.json`, plus a corresponding namespace in `apps/web/messages/{en,ar}.json` for the dashboard UI.
- **FR-044**: All frontend layouts in this module MUST use logical CSS properties (`ms-`, `me-`, `ps-`, `pe-`) so the deactivation modal and provisioning forms render correctly in RTL.

#### Audit & Observability

- **FR-045**: Every Azure-mutating operation (create, update licenses, update manager, deactivate, configure forwarding) MUST emit an audit log row with actor, target Azure user, operation, before/after summary, and timestamp.
- **FR-046**: Microsoft Graph errors (`code`, `message`, `requestId`) MUST be captured in the audit log to make support tickets reproducible without sharing access tokens.
- **FR-047**: Microsoft Graph access tokens MUST NEVER be logged in plaintext.

#### Reliability

- **FR-048**: Microsoft Graph 429 responses MUST be retried with the suggested `Retry-After` value, up to a per-request budget; subsequent failures MUST surface to the operator.
- **FR-049**: Long-running bulk operations (re-parenting many direct reports, multi-mailbox forwarding) MUST report progress to the UI rather than blocking on a single API call.

### Key Entities *(include if feature involves data)*

- **AzureConnection** — configuration for the integration. Attributes: tenant ID, client ID, encrypted client secret, redirect URIs, last-tested-at, last-test-status. Stored as keys in the existing `settings` table (M14) — no new table.
- **AzureUserMapping** — per-employee link to an Azure user. Attributes: HRM employee/admin id, Azure object id, Azure UPN, last-synced-at. New table.
- **AzureLicenseSku (read-through, not persisted)** — fetched live from Graph for license-picker UIs. Attributes: skuId, skuPartNumber, displayName, prepaidUnits.enabled, consumedUnits.
- **SharedMailbox (read-through, not persisted)** — fetched live from Graph for the deactivation modal. Attributes: id, displayName, primary smtp address.
- **DirectReport (read-through, not persisted)** — derived from a Graph query for `users?$filter=manager/id eq '{id}'`. Attributes: id, UPN, displayName.
- **DeactivationRecord** — single audit row per deactivation. Attributes: actor admin id, target Azure user mapping id, options checked (booleans), per-step status JSON, started-at, completed-at.
- **AzureAuditLog** — append-only log of every mutating Azure operation. Attributes: actor, target, operation, before/after summary, Graph requestId, timestamp.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of HRM admin and employee logins succeed via Microsoft SSO when the user has an active Azure account linked to an HRM record (no double-prompting, no extra forms).
- **SC-002**: HR Manager completes the new-user provisioning workflow (display name + UPN + manager + 1+ license) in under 2 minutes (median), down from the ~10 minutes the same task takes when split across HRM, Microsoft Entra, and Microsoft 365 admin centres.
- **SC-003**: HR Manager completes a full off-boarding (all three deactivation options) in under 3 minutes (median), down from ~15 minutes manually.
- **SC-004**: When the email-forwarding option is selected, ≥99% of emails sent to the deactivated user reach the chosen shared mailbox(es) within 1 minute of deactivation.
- **SC-005**: When license seats are exhausted at provisioning time, the operator sees a specific, actionable error within 5 seconds (no generic 500, no 30-second timeouts).
- **SC-006**: 100% of Azure-mutating operations are reproducible from the audit log alone — a support engineer can answer "who deactivated this user, when, and which options were chosen" without inspecting Microsoft logs.
- **SC-007**: Zero plaintext occurrences of the Azure client secret or Microsoft Graph access tokens in HRM logs, audit entries, or API responses (verified by automated scan in CI).
- **SC-008**: All Azure-related screens and modal copy are available in English and Arabic with no missing keys (CI key-parity check passes).
- **SC-009**: SSO failure rate (non-user errors — i.e. integration faults) ≤0.1% of attempts under normal Microsoft service conditions.
- **SC-010**: After a successful deactivation, the deactivated user disappears from the default "Active employees" list within 5 seconds, AND their leave history, attendance records, and documents remain retrievable from the "All employees" / "Terminated" view 100% of the time (no data loss).

---

## Implementation Hints

### Session Invalidation — Token Blacklist

When a user is deactivated (FR-036), their active HRM sessions must be invalidated within 60 seconds. The mechanism depends on whether Redis is available:

**With Redis (recommended for production):**

```ts
// On deactivation: blacklist every active refresh token for the user
//   key:   blacklist:jti:<jti>
//   value: "1"
//   TTL:   remaining lifetime of the token (seconds until exp)

async blacklistToken(jti: string, expiresAt: Date): Promise<void> {
  const ttlSeconds = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  await this.redis.set(`blacklist:jti:${jti}`, '1', 'EX', ttlSeconds);
}
```

`JwtAuthGuard` checks the blacklist on every request before accepting the token:

```ts
async canActivate(context: ExecutionContext): Promise<boolean> {
  const token = this.extractToken(context);
  const payload = this.jwtService.verify(token); // throws on invalid/expired

  // Check blacklist — O(1) Redis lookup
  const isBlacklisted = await this.redis.get(`blacklist:jti:${payload.jti}`);
  if (isBlacklisted) throw new UnauthorizedException({ messageKey: 'auth.session_invalidated' });

  return true;
}
```

The `jti` (JWT ID) MUST be included in every issued access token — add it to the JWT payload at issuance time using `IdGeneratorService`.

**Without Redis (fallback):**

A `token_blacklist` DB table stores `(jti TEXT PRIMARY KEY, expires_at TIMESTAMPTZ)`. `JwtAuthGuard` queries this table. A scheduled job (`@Cron`) purges expired rows daily. This is slower than Redis but requires no additional infrastructure.

```
token_blacklist
  jti         String   @id
  expires_at  DateTime
  created_at  DateTime @default(now())
```

The storage strategy is selected via an `AUTH_BLACKLIST_DRIVER=redis|db` env var (default: `db` so deployments work without Redis). When `redis`, the `RedisModule` must be configured.

---

### Manager Cycle Detection

Before saving a reporting-line change (FR-025, and the "Reassign direct reports" step in FR-033), perform a BFS traversal of the `reporting_to` chain to detect cycles.

```ts
// src/azure/utils/cycle-detection.util.ts

/**
 * Returns true if setting `userId`'s manager to `newManagerId` would
 * create a cycle in the reporting hierarchy.
 *
 * Algorithm: BFS upward from `newManagerId`. If we reach `userId`,
 * a cycle would form.
 *
 * @param getUserManager - async fn: given a user ID, returns their manager's
 *   Azure object ID (or null if no manager). Caller provides this so the
 *   function is testable without a Graph dependency.
 */
export async function wouldCreateCycle(
  userId: string,
  newManagerId: string,
  getUserManager: (id: string) => Promise<string | null>,
): Promise<boolean> {
  if (userId === newManagerId) return true; // self-reference

  const visited = new Set<string>();
  let current: string | null = newManagerId;

  while (current !== null) {
    if (current === userId) return true; // cycle detected
    if (visited.has(current)) break;     // already-traversed branch — no cycle from here
    visited.add(current);
    current = await getUserManager(current);
  }

  return false;
}
```

Call `wouldCreateCycle` before any `PUT /users/{id}/manager/$ref` call. If it returns `true`, throw:

```ts
throw new BadRequestException({ messageKey: 'azure.manager_cycle_detected' });
```

Also call this check during the deactivation modal's "Reassign direct reports" step — if the chosen replacement manager is itself a direct report of the user being deactivated, the cycle would form immediately (the modal blocks as per Edge Cases and FR-029):

```ts
throw new BadRequestException({ messageKey: 'azure.replacement_is_direct_report' });
```

---

### License Forwarding Grace Period

The Settings module (M14) exposes a configurable `azure_grace_period_days` setting (default: 30, range: 0–90). During this period after the integration is first enabled, employees who already have local passwords may continue to sign in with either method. After the grace period, only Azure AD SSO is accepted for accounts that have an Azure mapping.

**Storage:** add `azure_grace_period_days` and `azure_sso_enabled_at` as keys in the existing `settings` table (no new table required).

**Enforcement in `JwtAuthGuard` / `AuthService`:**

```ts
async resolveLoginMethod(employee: Employee): Promise<'local' | 'azure' | 'both'> {
  const settings = await this.settingsService.getAzureSettings();

  if (!settings.ssoEnabledAt) return 'local'; // integration not configured

  const gracePeriodDays = settings.gracePeriodDays ?? 30;
  const gracePeriodEnd = addDays(settings.ssoEnabledAt, gracePeriodDays);
  const gracePeriodActive = isAfter(gracePeriodEnd, new Date());

  const hasAzureMapping = await this.azureUserMappingRepo.existsForEmployee(employee.id);

  if (!hasAzureMapping) return 'local'; // unlinked employees always use local
  if (gracePeriodActive) return 'both'; // within grace period: both methods allowed
  return 'azure';                       // grace period expired: Azure only
}
```

The login endpoint (`POST /auth/employee/login` for email/password) checks `resolveLoginMethod`. If the result is `'azure'`, it throws:

```ts
throw new UnauthorizedException({ messageKey: 'azure.sso_required_grace_period_expired' });
```

**Settings UI** (`Settings > Integrations > Microsoft Azure`):
- Field: "Local password grace period" — number input (days), shown after the integration is first successfully connected.
- After `azure_sso_enabled_at` is set and the grace period passes, the field becomes read-only (shown as "Grace period ended on <date>").

**Translation keys required** (both `en` and `ar`):

| Key | Purpose |
|---|---|
| `azure.sso_required_grace_period_expired` | Login blocked — Azure only after grace period |
| `azure.grace_period_active_days_remaining` | Info toast showing N days left |
| `azure.grace_period_ended` | Shown in settings once grace period has passed |

---

## Assumptions

- The deployment's tenant is using Microsoft Entra ID (Azure AD) — not a hybrid AD-only environment without cloud sync. AD Connect / hybrid scenarios are out of scope for v1.
- Each HRM deployment uses exactly one Azure tenant; no cross-tenant federation.
- The Azure app registration backing the integration has been granted the necessary application permissions (`User.ReadWrite.All`, `Directory.ReadWrite.All`, `MailboxSettings.ReadWrite`, `Group.Read.All`, `LicenseAssignment.ReadWrite.All`) and admin consent has been performed.
- Email forwarding is configured at the user mailbox level (`mailboxSettings.forwardingSmtpAddress` with `forwardingSmtpAddress` and `deliverToMailboxAndForward = false`) — the system does not configure transport rules or convert mailboxes to shared mailboxes (those remain manual operations performed by the Microsoft 365 admin if desired).
- Shared mailboxes already exist in the tenant before being selected as forwarding targets — the system does not create new shared mailboxes.
- License SKUs are managed at the tenant level by the Microsoft 365 admin; HRM only assigns/removes existing SKUs and never purchases new licenses.
- "Reassign direct reports" only updates the `manager` attribute in Azure AD; HRM's internal reporting hierarchy (in M04 employee profiles) is updated via the existing M04 endpoint as part of the same transaction so HRM and Azure stay in sync.
- The "deactivate" action disables the Azure account but does NOT delete it; deletion remains a manual action a Microsoft 365 admin performs after the retention window. This matches Microsoft's recommended off-boarding pattern.
- The HRM-side outcome of deactivation is "termination" (employment-status change), NOT a soft-delete — the employee row stays addressable so leave balance closeout, final attendance reports, document retrieval, and other off-boarding-adjacent HR tasks still work. M04 is expected to expose an employment-status field (or equivalent) that this module updates; if M04 currently has only a soft-delete column and no employment-status column, M04 SHOULD be extended in this same feature branch to add the field rather than overloading `deleted_at`.
- This module depends on M02 (auth — for session shape and JWT issuance), M03 (RBAC — for new permission), M04 (employee — to attach Azure mappings), M14 (settings — for storing the encrypted Azure config), and M19 (dashboard shell — for nav placement).
- The platform's existing `AES-256-GCM` `ENCRYPTION_KEY` is reused; no new key material is required.
- Microsoft Graph rate limits and 429 handling are applied as described in Microsoft's published guidance; bursts (e.g. re-parenting 50 direct reports) are paced accordingly.
- "Sharable mail" in the original request is interpreted as "existing shared mailboxes in the tenant" (the standard Microsoft 365 concept), not as creating a new shared mailbox per off-boarded user.
- All Azure-management features are gated by a single new permission so customers can scope them independently of the existing `EMPLOYEE_*` permissions.
