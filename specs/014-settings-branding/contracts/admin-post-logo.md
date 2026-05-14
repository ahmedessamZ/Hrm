# Contract: POST /api/v1/admin/settings/logo

**Operation:** `uploadLogo`  
**Auth:** `JwtAuthGuard` (global) + `AdminGuard`  
**Permissions:** Admin user type.

## Request

| Header | Value |
|---|---|
| `Authorization` / Cookie | Required (admin) |
| `Content-Type` | `multipart/form-data; boundary=...` |

### Multipart form fields

| Field | Type | Required | Rules |
|---|---|---|---|
| `variant` | text | yes | enum: `light` \| `dark` |
| `file` | file | yes | image, max **2 MB**, MIME ∈ `image/jpeg`, `image/png`, `image/svg+xml`. **No dimension or aspect-ratio validation** (Clarification Q3). |

## Response — 201 Created

```json
{
  "status": true,
  "message": "Logo uploaded successfully",
  "data": {
    "variant": "light",
    "file": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "url": "https://storage.example.com/branding/.../logo-light.png",
      "original_name": "logo-light.png",
      "mime_type": "image/png",
      "size": 102400
    }
  }
}
```

## Errors

| Status | When |
|---|---|
| `401` | Missing / invalid JWT |
| `403` | Not an admin |
| `413` | Multer-level rejection — body > 2 MB |
| `422` | Missing `variant`, invalid `variant`, missing `file`, disallowed MIME, or DTO failure. `{ status:false, message:"Validation failed", errors:{ variant:[…] | file:[…] } }` |
| `500` | Storage upload or DB write failed (after multer accepted the request) |

## Behavior — atomicity (Clarification Q2)

1. **Upload new file** to storage (`StorageService.upload(buffer, mime, 'branding', originalName)`) — yields a `File` row + UUID.
2. **Read prior setting** (`prisma.setting.findUnique({ where: { key: 'logo_<variant>' } })`) to capture the old file UUID, if any.
3. **Upsert setting value** to the new file UUID.
4. **Delete old file** if step 2 found one (`StorageService.delete(oldFileId)`). On failure: log a warning and proceed; the new logo is already live.

If step 1 throws → no DB change, request fails with 500/422.  
If step 3 throws after step 1 succeeded → the just-uploaded file is removed in a `catch` to avoid orphans, then the original error is re-thrown. The old logo (if any) is untouched.

## Notes

- `Cache-Control` on the public endpoint is 60s, so a refreshed login page may briefly show the old logo for up to a minute. Documented behavior; not a bug.
