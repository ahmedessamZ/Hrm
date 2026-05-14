# API Contract: M12 — Medical Insurance (Admin)

**Base path**: `/api/v1/admin/medical-records`
**Auth**: All endpoints require `JwtAuthGuard` (global) + `AdminGuard` + `PermissionsGuard`

---

## GET /api/v1/admin/medical-records

List all medical records with pagination and filters.

**Permission**: `medical-records.view`

**Query Parameters**:

| Param | Type | Required | Default | Notes |
|---|---|---|---|---|
| `search` | string | No | — | Case-insensitive substring match on employee name |
| `employee_id` | UUID | No | — | Filter by specific employee |
| `insurance_status` | enum | No | — | `not_applicable` \| `pending` \| `done` |
| `insurance_relation` | enum | No | — | `self` \| `spouse` \| `child` \| `parent` |
| `sort_by` | enum | No | `created_at` | `created_at` \| `annual_cost` \| `monthly_cost` \| `activation_date` |
| `sort_order` | enum | No | `desc` | `asc` \| `desc` |
| `page` | number | No | `1` | Min: 1 |
| `limit` | number | No | `15` | Min: 1, Max: 100 |

**Response 200**:
```json
{
  "status": true,
  "message": "Medical records retrieved",
  "data": [
    {
      "id": "uuid",
      "employee": { "id": "uuid", "name": "Ahmed Essam", "employee_id": "EMP005" },
      "insurance_status": "done",
      "insurance_relation": "self",
      "insurance_number": "INS-2025-00123",
      "annual_cost": 12000.00,
      "monthly_cost": 1000.00,
      "activation_date": "2025-01-01",
      "deactivation_date": null,
      "notes": null,
      "created_at": "2025-01-01T00:00:00.000Z",
      "updated_at": "2025-01-01T00:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 15, "total": 42, "totalPages": 3 }
}
```

---

## POST /api/v1/admin/medical-records

Create a new medical insurance record for an employee.

**Permission**: `medical-records.create`

**Request Body**:
```json
{
  "employee_id": "uuid (required)",
  "insurance_status": "not_applicable | pending | done (required)",
  "insurance_relation": "self | spouse | child | parent (required)",
  "insurance_number": "string max 100 (optional)",
  "annual_cost": "number min 0 (required, 0 = unknown)",
  "monthly_cost": "number min 0 (required, 0 = unknown)",
  "activation_date": "YYYY-MM-DD (optional)",
  "deactivation_date": "YYYY-MM-DD (optional, must be >= activation_date)",
  "notes": "string max 2000 (optional)"
}
```

**Response 201**: Full `MedicalRecordResource`

**Errors**:
| Code | Condition |
|---|---|
| 404 | `employee_id` references non-existent or soft-deleted employee |
| 422 | Validation failure (invalid enum, deactivation_date < activation_date, etc.) |

---

## GET /api/v1/admin/medical-records/employee/:employeeId

Get all medical records for a specific employee (self + dependents).

**Permission**: `medical-records.view`

**Path Params**: `employeeId` — UUID of the employee

**Response 200**:
```json
{
  "status": true,
  "message": "Medical records retrieved",
  "data": [ /* array of MedicalRecordResource, may be empty */ ]
}
```

**Errors**:
| Code | Condition |
|---|---|
| 404 | Employee does not exist or is soft-deleted |

> **Route ordering note**: This route MUST be registered BEFORE `GET /:id` in the controller to prevent NestJS matching `employee` as an `:id` segment.

---

## GET /api/v1/admin/medical-records/:id

Get a single medical record by ID.

**Permission**: `medical-records.view`

**Path Params**: `id` — UUID of the medical record

**Response 200**: Full `MedicalRecordResource`

**Errors**:
| Code | Condition |
|---|---|
| 404 | Record not found |

---

## PATCH /api/v1/admin/medical-records/:id

Partially update a medical record. All fields optional. `employee_id` cannot be changed.

**Permission**: `medical-records.update`

**Request Body** (all optional):
```json
{
  "insurance_status": "not_applicable | pending | done",
  "insurance_relation": "self | spouse | child | parent",
  "insurance_number": "string | null",
  "annual_cost": "number min 0",
  "monthly_cost": "number min 0",
  "activation_date": "YYYY-MM-DD | null",
  "deactivation_date": "YYYY-MM-DD | null",
  "notes": "string | null"
}
```

**Response 200**: Updated `MedicalRecordResource`

**Errors**:
| Code | Condition |
|---|---|
| 404 | Record not found |
| 422 | Validation failure |

> Deactivated records (past `deactivation_date`) remain fully editable.

---

## DELETE /api/v1/admin/medical-records/:id

Permanently delete a medical record.

**Permission**: `medical-records.delete`

**Response 200**:
```json
{ "status": true, "message": "Medical record deleted successfully", "data": null }
```

**Errors**:
| Code | Condition |
|---|---|
| 404 | Record not found |
