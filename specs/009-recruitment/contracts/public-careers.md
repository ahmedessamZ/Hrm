# API Contract: Public Careers Endpoints

**Base path**: `/api/v1/careers`  
**Auth**: `@Public()` — no authentication required  
**Rate limiting**: Global ThrottlerGuard applies. Public apply endpoint additionally enforces 5 submissions per email per hour (DB-level).

---

## `GET /api/v1/careers`

**Description**: List open job openings for the public careers page.  
**Filter**: `status = open` AND `start_date <= today` AND `end_date >= today` AND `deleted_at IS NULL`

**Query params**:
| Param | Type | Description |
|---|---|---|
| `search` | string | Filter by title (case-insensitive) |
| `department_id` | UUID | Filter by department |
| `category_id` | UUID | Filter by job category |
| `work_type` | string | Filter: `full_time`, `part_time`, `contract`, `internship` |
| `experience_level` | string | Filter: `entry`, `junior`, `mid`, `senior`, `lead` |
| `page` | number | Default: 1 |
| `per_page` | number | Default: 15, max: 100 |

**Response 200**:
```json
{
  "status": true,
  "message": "Jobs retrieved",
  "data": [
    {
      "id": "uuid",
      "title": "Senior Backend Developer",
      "slug": "senior-backend-developer",
      "department": { "id": "uuid", "name": "Engineering" },
      "category": { "id": "uuid", "name": "Engineering" },
      "work_type": "full_time",
      "work_mode": "hybrid",
      "experience_level": "senior",
      "short_description": "We are looking for...",
      "start_date": "2026-04-01",
      "end_date": "2026-06-30"
    }
  ],
  "meta": { "page": 1, "limit": 15, "total": 42, "totalPages": 3 }
}
```

---

## `GET /api/v1/careers/:slug`

**Description**: Public job detail page.  
**Filter**: `status = open` AND not soft-deleted.

**Response 200**:
```json
{
  "status": true,
  "message": "Job retrieved",
  "data": {
    "id": "uuid",
    "title": "Senior Backend Developer",
    "slug": "senior-backend-developer",
    "department": { "id": "uuid", "name": "Engineering" },
    "position": { "id": "uuid", "name": "Backend Developer" },
    "category": { "id": "uuid", "name": "Engineering" },
    "work_type": "full_time",
    "work_mode": "hybrid",
    "experience_level": "senior",
    "short_description": "...",
    "long_description": "...",
    "requirements": "- 5+ years...",
    "benefits": "- Competitive salary...",
    "start_date": "2026-04-01",
    "end_date": "2026-06-30",
    "custom_questions": [
      {
        "id": "uuid",
        "question_text": "Why do you want to join?",
        "question_type": "text",
        "options": null,
        "is_required": true,
        "order": 1
      }
    ]
  }
}
```

**Errors**: 404 if slug not found or job not open

---

## `POST /api/v1/careers/:slug/apply`

**Description**: Submit a job application from the public careers page.  
**Content-Type**: `multipart/form-data`

**Rate limiting**: 5 applications per `applicant_email` per hour. Returns 429 if exceeded.

**Body fields**:
| Field | Type | Required | Validation |
|---|---|---|---|
| `first_name` | string | Yes | max 255 |
| `last_name` | string | Yes | max 255 |
| `applicant_email` | string | Yes | valid email |
| `applicant_phone` | string | No | max 50 |
| `linkedin_url` | string | No | valid URL, max 500 |
| `cover_letter` | string | No | text |
| `years_of_experience` | number | No | integer ≥ 0, default 0 |
| `cv` | file | No | PDF only, max 5MB |
| `answers` | JSON string | No | array of `{ question_id: UUID, answer: string }` |

**Behavior**:
- Slug resolves to a `status = open` job; 404 if not found or closed
- Validates all `is_required = true` custom questions for the job have answers; 422 if missing
- CV uploaded to storage (`collection: 'cvs'`), linked via `cv_file_id`
- Application assigned to `is_default = true` stage (or lowest-order stage if no default)
- On success: emits `recruitment.stage_changed` event if default stage has email configured

**Response 201**:
```json
{
  "status": true,
  "message": "Application submitted successfully",
  "data": { "id": "uuid", "applied_at": "2026-04-22T10:00:00.000Z" }
}
```

**Errors**:
| Code | Reason |
|---|---|
| 404 | Job not found or not open |
| 422 | Missing required answers, invalid file type |
| 429 | Rate limit exceeded (5 apps/email/hour) |
