# API Contract: Admin Recruitment Endpoints

**Base path**: `/api/v1/admin/recruitment`  
**Guards**: `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally)  
**Response envelope**: `{ status: true, message: string, data: T }` (success) | `{ status: false, message: string, errors?: object }` (error)

---

## Job Categories

### `GET /categories`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: JobCategoryResource[] }`

### `POST /categories`
**Permission**: `RECRUITMENT_CREATE`  
**Body**: `{ name: string, description?: string, is_active?: boolean }`  
**Response 201**: `{ data: JobCategoryResource }`  
**Errors**: 409 if name already exists, 422 on validation failure

### `GET /categories/:id`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: JobCategoryResource }`  
**Errors**: 404 if not found

### `PUT /categories/:id`
**Permission**: `RECRUITMENT_UPDATE`  
**Body**: Partial of create body  
**Response**: `{ data: JobCategoryResource }`  
**Errors**: 404, 409 (duplicate name), 422

### `DELETE /categories/:id`
**Permission**: `RECRUITMENT_DELETE`  
**Response**: `{ data: null, message: "Category deleted" }`  
**Errors**: 404, 409 if category has active job openings

---

## Job Openings

### `GET /jobs`
**Permission**: `RECRUITMENT_VIEW`  
**Query**: `search?, department_id?, category_id?, status?, work_type?, experience_level?, sort_by?, sort_order?, page?, per_page?`  
**Response**: `{ data: JobOpeningListResource[], meta: PaginationMeta }`

### `POST /jobs`
**Permission**: `RECRUITMENT_CREATE`  
**Body**: `{ title, department_id, position_id, job_category_id?, work_type, experience_level, short_description, long_description?, requirements?, benefits?, start_date, end_date, status?, custom_question_ids? }`  
**Response 201**: `{ data: JobOpeningResource }`  
**Errors**: 404 (department/position not found), 422

### `GET /jobs/:id`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: JobOpeningResource }` — includes `custom_questions[]` and `applications_count`  
**Errors**: 404

### `PUT /jobs/:id`
**Permission**: `RECRUITMENT_UPDATE`  
**Body**: Partial of create body. Status changes validated against state machine.  
**Response**: `{ data: JobOpeningResource }`  
**Errors**: 404, 400 (invalid status transition), 422

### `DELETE /jobs/:id`
**Permission**: `RECRUITMENT_DELETE`  
**Effect**: Sets `deleted_at` (soft delete). Applications remain.  
**Response**: `{ data: null, message: "Job deleted" }`  
**Errors**: 404

### `GET /jobs/:id/applications`
**Permission**: `RECRUITMENT_VIEW`  
**Query**: `stage_id?, status?, search?, page?, per_page?`  
**Response**: `{ data: JobApplicationListResource[], meta: PaginationMeta }`

---

## Applications

### `GET /applications`
**Permission**: `RECRUITMENT_VIEW`  
**Query**: `search?, job_id?, stage_id?, status?, sort_by?, sort_order?, page?, per_page?`  
**Response**: `{ data: JobApplicationListResource[], meta: PaginationMeta }`

### `POST /applications`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Body**: `{ job_opening_id, first_name, last_name, applicant_email, applicant_phone?, linkedin_url?, cover_letter?, years_of_experience?, answers?: [{question_id, answer}] }`  
**Note**: CV upload not available on admin-create path (no multipart). Assign to default/lowest stage.  
**Response 201**: `{ data: JobApplicationResource }`  
**Errors**: 404 (job not found), 422 (missing required answers)

### `GET /applications/:id`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: JobApplicationResource }` — includes `answers[]`, `notes[]`, `cv`  
**Errors**: 404

### `PUT /applications/:id/stage`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Body**: `{ stage_id: UUID, send_email?: boolean }`  
**Effect**: Moves application to target stage. Emits `recruitment.stage_changed` event if stage has email template and `send_email != false`.  
**Response**: `{ data: JobApplicationResource }`  
**Errors**: 404 (application or stage not found)

### `PUT /applications/:id/status`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Body**: `{ status: "new" | "in_review" | "shortlisted" | "rejected" | "hired" }`  
**Note**: Status update is independent of stage. Does NOT trigger email.  
**Response**: `{ data: JobApplicationResource }`  
**Errors**: 404, 422

### `POST /applications/:id/notes`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Body**: `{ note: string, is_internal?: boolean }`  
**Response 201**: `{ data: ApplicationNoteResource }`  
**Errors**: 404, 422

---

## Pipeline Stages

### `GET /stages`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: JobStageResource[] }` — ordered by `order` ASC

### `POST /stages`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Body**: `{ name, order, color?, email_subject?, email_body?, is_default? }`  
**Response 201**: `{ data: JobStageResource }`  
**Errors**: 422

### `GET /stages/:id`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: JobStageResource }`  
**Errors**: 404

### `PUT /stages/:id`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Body**: Partial of create body  
**Effect**: If `order` changes, shifts other stages. If `is_default: true`, unsets previous default.  
**Response**: `{ data: JobStageResource }`  
**Errors**: 404, 422

### `DELETE /stages/:id`
**Permission**: `RECRUITMENT_MANAGE_PIPELINE`  
**Errors**: 404, 409 (default stage or has applications)

---

## Custom Questions

### `GET /questions`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: CustomQuestionResource[] }`

### `POST /questions`
**Permission**: `RECRUITMENT_CREATE`  
**Body**: `{ question_text, question_type, options?: string[], is_required? }`  
**Validation**: `options` required (min 2 items) when `question_type` is `select` or `checkbox`  
**Response 201**: `{ data: CustomQuestionResource }`  
**Errors**: 422

### `GET /questions/:id`
**Permission**: `RECRUITMENT_VIEW`  
**Response**: `{ data: CustomQuestionResource }`  
**Errors**: 404

### `PUT /questions/:id`
**Permission**: `RECRUITMENT_UPDATE`  
**Body**: Partial of create body  
**Response**: `{ data: CustomQuestionResource }`  
**Errors**: 404, 422

### `DELETE /questions/:id`
**Permission**: `RECRUITMENT_DELETE`  
**Errors**: 404, 409 (question linked to a job opening)
