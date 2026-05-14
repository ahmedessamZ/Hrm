# M023 — Data Model (Frontend)

> M023 is frontend-only. No Prisma schema changes. All data models are API response shapes consumed from M09 backend endpoints.

## Types already in `packages/types/src/recruitment.ts`

All types below are already defined and accurate. No additions needed to `@hrm/types`.

### `WorkType`
```typescript
type WorkType = 'full_time' | 'part_time' | 'contract' | 'internship';
```

### `WorkMode`
```typescript
type WorkMode = 'remote' | 'onsite' | 'hybrid';
```

### `ExperienceLevel`
```typescript
type ExperienceLevel = 'entry' | 'junior' | 'mid' | 'senior' | 'lead';
```

### `JobStatus`
```typescript
type JobStatus = 'draft' | 'open' | 'closed' | 'archived';
```

### `ApplicationStatus`
```typescript
type ApplicationStatus = 'new' | 'in_review' | 'shortlisted' | 'rejected' | 'hired';
```

### `QuestionType`
```typescript
type QuestionType = 'text' | 'textarea' | 'select' | 'checkbox' | 'date' | 'file_upload' | 'toggle';
```

### `JobCategoryResource`
| Field | Type | Notes |
|---|---|---|
| `id` | `string` | UUID |
| `name` | `string` | |
| `description` | `string \| null` | |
| `is_active` | `boolean` | |
| `jobs_count` | `number` | |
| `created_at` | `string` | ISO |
| `updated_at` | `string` | ISO |

### `JobStageResource`
| Field | Type | Notes |
|---|---|---|
| `id` | `string` | UUID |
| `name` | `string` | |
| `order` | `number` | 1-based, controls Kanban column order |
| `color` | `string \| null` | hex (`#rrggbb`) |
| `email_subject` | `string \| null` | |
| `email_body` | `string \| null` | |
| `send_email` | `boolean` | |
| `is_default` | `boolean` | |
| `is_active` | `boolean` | |
| `applications_count` | `number` | |
| `created_at` | `string` | ISO |
| `updated_at` | `string` | ISO |

### `CustomQuestionResource`
| Field | Type | Notes |
|---|---|---|
| `id` | `string` | UUID |
| `question_text` | `string` | |
| `question_type` | `QuestionType` | |
| `options` | `string[] \| null` | required for `select`/`checkbox` types |
| `is_required` | `boolean` | |
| `is_active` | `boolean` | |
| `created_at` | `string` | ISO |
| `updated_at` | `string` | ISO |

### `JobOpeningListResource`
| Field | Type | Notes |
|---|---|---|
| `id` | `string` | UUID |
| `title` | `string` | |
| `slug` | `string` | |
| `department` | `{ id, name }` | |
| `category` | `{ id, name } \| null` | optional |
| `work_type` | `WorkType` | employment contract |
| `work_mode` | `WorkMode \| null` | location preference |
| `experience_level` | `ExperienceLevel` | |
| `status` | `JobStatus` | |
| `start_date` | `string` | `YYYY-MM-DD` |
| `end_date` | `string` | `YYYY-MM-DD` |
| `applications_count` | `number` | |
| `created_at` | `string` | ISO |

### `JobOpeningResource` (extends `JobOpeningListResource`)
Additional fields:
| Field | Type | Notes |
|---|---|---|
| `position` | `{ id, name }` | |
| `short_description` | `string` | |
| `long_description` | `string \| null` | |
| `requirements` | `string \| null` | |
| `benefits` | `string \| null` | |
| `created_by` | `{ id, name }` | |
| `custom_questions` | `Array<{ id, question_text, question_type, options, is_required, order }>` | attached questions |
| `updated_at` | `string` | ISO |

### `ApplicationNoteResource`
| Field | Type | Notes |
|---|---|---|
| `id` | `string` | UUID |
| `note` | `string` | note text (not `content`) |
| `is_internal` | `boolean` | always true for admin-created notes |
| `admin` | `{ id, name }` | author (not `author`) |
| `created_at` | `string` | ISO |

### `JobApplicationListResource`
| Field | Type | Notes |
|---|---|---|
| `id` | `string` | UUID |
| `job` | `{ id, title, slug }` | |
| `stage` | `{ id, name, color }` | current pipeline stage |
| `first_name` | `string` | |
| `last_name` | `string` | no combined `applicant_name` field |
| `applicant_email` | `string` | |
| `applicant_phone` | `string \| null` | |
| `status` | `ApplicationStatus` | |
| `applied_at` | `string` | ISO |

### `JobApplicationResource` (extends `JobApplicationListResource`)
Additional fields:
| Field | Type | Notes |
|---|---|---|
| `linkedin_url` | `string \| null` | |
| `cover_letter` | `string \| null` | |
| `years_of_experience` | `number` | |
| `cv` | `{ id, url, original_name } \| null` | not a flat `cv_url` string |
| `answers` | `Array<{ question_id, question_text, question_type, answer_text }>` | |
| `notes` | `ApplicationNoteResource[]` | |
| `created_at` | `string` | ISO |
| `updated_at` | `string` | ISO |

> **Not available:** `stage_history` — backend does not expose this. Stage History section in ApplicationDetail is omitted.

---

## Local form state types (not in `@hrm/types`)

These are form-layer types local to the components.

### `JobFormValues`
```typescript
interface JobFormValues {
  title: string;
  department_id: string;
  position_id: string;
  job_category_id?: string;
  work_type: WorkType;
  work_mode?: WorkMode;
  experience_level: ExperienceLevel;
  short_description: string;
  long_description?: string;
  requirements?: string;
  benefits?: string;
  start_date: string;        // YYYY-MM-DD
  end_date: string;          // YYYY-MM-DD
  status: 'draft' | 'open';
  custom_question_ids: string[];
}
```

### `KanbanColumn` (local to `ApplicationKanban`)
```typescript
interface KanbanColumn {
  stage: JobStageResource;
  applications: JobApplicationListResource[];
}
```
