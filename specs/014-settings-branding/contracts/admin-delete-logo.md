# Contract: DELETE /api/v1/admin/settings/logo/:variant

**Operation:** `deleteLogo`  
**Auth:** `JwtAuthGuard` (global) + `AdminGuard`  
**Permissions:** Admin user type.

## Request

| Header / Param | Value |
|---|---|
| `Authorization` / Cookie | Required (admin) |
| URL param `:variant` | enum: `light` \| `dark` |
| Body | None |

## Response — 204 No Content

Empty body on success.

## Errors

| Status | When |
|---|---|
| `400` | `:variant` is not `light` or `dark` (rejected by inline Zod) |
| `401` | Missing / invalid JWT |
| `403` | Not an admin |
| `404` | No logo currently set for the requested variant (setting value is `null` or row missing). Body: `{ status:false, message:"Logo not found", errors:{ variant:["No logo set"] } }` |
| `500` | Storage delete or DB write failed |

## Behavior

1. Read the current `value` for `logo_<variant>` setting.
2. If `null` / missing → return `404`.
3. `StorageService.delete(currentFileId)` — removes the file from storage and the `files` row.
4. `prisma.setting.update({ where: { key }, data: { value: null } })`.

If step 3 throws, the setting is **not** nulled (DB still references the file ID). The error propagates as 500. (No compensating-action design — this is a rare admin operation; orphan recovery via re-upload is acceptable.)
