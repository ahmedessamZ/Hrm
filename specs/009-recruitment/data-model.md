# Data Model: M09 — Recruitment API

## New Enums (Prisma)

| Enum | Values |
|---|---|
| `WorkType` | `full_time`, `part_time`, `contract`, `internship` |
| `WorkMode` | `remote`, `onsite`, `hybrid` |
| `ExperienceLevel` | `entry`, `junior`, `mid`, `senior`, `lead` |
| `JobStatus` | `draft`, `open`, `closed`, `archived` |
| `ApplicationStatus` | `new_status` (`@map("new")`), `in_review`, `shortlisted`, `rejected`, `hired` |
| `QuestionType` | `text`, `textarea`, `select`, `checkbox`, `date`, `file_upload`, `toggle` |

> `ApplicationStatus.new_status` is mapped to DB value `"new"` because `new` is a TypeScript/Prisma reserved word.

---

## New Models

### `JobCategory`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK, id injected by IdGeneratorService |
| `name` | `String` | `VARCHAR(255)` | `@unique` |
| `description` | `String?` | `TEXT` | nullable |
| `isActive` | `Boolean` | `BOOLEAN` | `@default(true)` |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |
| `updatedAt` | `DateTime` | `TIMESTAMP` | `@updatedAt` |

Relations: `jobOpenings JobOpening[]`

---

### `JobOpening`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `title` | `String` | `VARCHAR(255)` | NOT NULL |
| `slug` | `String` | `VARCHAR(255)` | `@unique` NOT NULL |
| `departmentId` | `String` | `UUID` | FK → `departments.id` |
| `positionId` | `String` | `UUID` | FK → `positions.id` |
| `jobCategoryId` | `String?` | `UUID` | FK → `job_categories.id`, nullable |
| `workType` | `WorkType` | `ENUM` | NOT NULL |
| `workMode` | `WorkMode?` | `ENUM` | nullable |
| `experienceLevel` | `ExperienceLevel` | `ENUM` | NOT NULL |
| `shortDescription` | `String` | `VARCHAR(500)` | NOT NULL |
| `longDescription` | `String?` | `TEXT` | nullable |
| `requirements` | `String?` | `TEXT` | nullable |
| `benefits` | `String?` | `TEXT` | nullable |
| `startDate` | `DateTime` | `DATE` | NOT NULL |
| `endDate` | `DateTime` | `DATE` | NOT NULL |
| `status` | `JobStatus` | `ENUM` | `@default(draft)` |
| `createdBy` | `String` | `UUID` | FK → `admins.id` |
| `deletedAt` | `DateTime?` | `TIMESTAMP` | nullable (soft delete) |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |
| `updatedAt` | `DateTime` | `TIMESTAMP` | `@updatedAt` |

Relations: `department`, `position`, `category`, `creator (Admin)`, `customQuestions JobCustomQuestion[]`, `applications JobApplication[]`

**Indexes**: `@@index([status, deletedAt])`, `@@index([departmentId])`, `@@index([slug])`

**State machine** (enforced in service, not DB):
```
draft → open → closed ⇄ open
                closed → archived (terminal)
```

---

### `JobStage`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `name` | `String` | `VARCHAR(255)` | NOT NULL |
| `order` | `Int` | `INTEGER` | NOT NULL |
| `color` | `String?` | `VARCHAR(7)` | nullable, hex format |
| `emailSubject` | `String?` | `VARCHAR(255)` | nullable |
| `emailBody` | `String?` | `TEXT` | nullable |
| `sendEmail` | `Boolean` | `BOOLEAN` | `@default(true)` |
| `isDefault` | `Boolean` | `BOOLEAN` | `@default(false)` |
| `isActive` | `Boolean` | `BOOLEAN` | `@default(true)` |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |
| `updatedAt` | `DateTime` | `TIMESTAMP` | `@updatedAt` |

Relations: `applications JobApplication[]`

**Seed data** (6 default stages):

| order | name | isDefault | sendEmail | emailBody |
|---|---|---|---|---|
| 1 | Applied | true | true | "Thank you for applying to {{job_title}}…" |
| 2 | Screening | false | false | null |
| 3 | Interview | false | true | "We'd like to invite you to an interview…" |
| 4 | Offer | false | true | "We are pleased to make you an offer…" |
| 5 | Rejected | false | true | "Thank you for your time, unfortunately…" |
| 6 | Hired | false | true | "Congratulations! We are thrilled to welcome you…" |

**Business rules** (enforced in service):
- Only one `isDefault = true` at a time — setting a new default unsets the previous
- Default stage cannot be deleted (409)
- Stage with applications cannot be deleted (409)

---

### `CustomQuestion`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `questionText` | `String` | `VARCHAR(500)` | NOT NULL |
| `questionType` | `QuestionType` | `ENUM` | NOT NULL |
| `options` | `Json?` | `JSONB` | nullable; required for `select`/`checkbox` types |
| `isRequired` | `Boolean` | `BOOLEAN` | `@default(false)` |
| `isActive` | `Boolean` | `BOOLEAN` | `@default(true)` |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |
| `updatedAt` | `DateTime` | `TIMESTAMP` | `@updatedAt` |

Relations: `jobQuestions JobCustomQuestion[]`, `answers JobApplicationAnswer[]`

---

### `JobCustomQuestion` (join table)

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `jobOpeningId` | `String` | `UUID` | FK → `job_openings.id` |
| `customQuestionId` | `String` | `UUID` | FK → `custom_questions.id` |
| `order` | `Int` | `INTEGER` | `@default(0)` |

Unique: `@@unique([jobOpeningId, customQuestionId])`

---

### `JobApplication`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `jobOpeningId` | `String` | `UUID` | FK → `job_openings.id` |
| `jobStageId` | `String` | `UUID` | FK → `job_stages.id` |
| `firstName` | `String` | `VARCHAR(255)` | NOT NULL |
| `lastName` | `String` | `VARCHAR(255)` | NOT NULL |
| `applicantEmail` | `String` | `VARCHAR(255)` | NOT NULL |
| `applicantPhone` | `String?` | `VARCHAR(50)` | nullable |
| `linkedinUrl` | `String?` | `VARCHAR(500)` | nullable |
| `coverLetter` | `String?` | `TEXT` | nullable |
| `cvFileId` | `String?` | `UUID` | FK → `files.id`, nullable |
| `yearsOfExperience` | `Int` | `INTEGER` | `@default(0)` |
| `rating` | `Int?` | `INTEGER` | nullable, 1–5 |
| `status` | `ApplicationStatus` | `ENUM` | `@default(new_status)` |
| `appliedAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |
| `updatedAt` | `DateTime` | `TIMESTAMP` | `@updatedAt` |

Relations: `jobOpening`, `stage (JobStage)`, `cvFile (File)?`, `answers JobApplicationAnswer[]`, `notes JobApplicationNote[]`

**Indexes**: `@@index([jobOpeningId, jobStageId])`, `@@index([applicantEmail, appliedAt])` (rate limiting query)

---

### `JobApplicationAnswer`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `jobApplicationId` | `String` | `UUID` | FK → `job_applications.id` |
| `customQuestionId` | `String` | `UUID` | FK → `custom_questions.id` |
| `answerText` | `String` | `TEXT` | NOT NULL |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |

Unique: `@@unique([jobApplicationId, customQuestionId])`

---

### `JobApplicationNote`

| Field | Prisma Type | DB Type | Constraints |
|---|---|---|---|
| `id` | `String` | `UUID` | PK |
| `jobApplicationId` | `String` | `UUID` | FK → `job_applications.id` |
| `adminId` | `String` | `UUID` | FK → `admins.id` |
| `note` | `String` | `TEXT` | NOT NULL |
| `isInternal` | `Boolean` | `BOOLEAN` | `@default(true)` |
| `createdAt` | `DateTime` | `TIMESTAMP` | `@default(now())` |

---

## Modified Existing Models

### `Admin` — add back-relations
```prisma
jobOpeningsCreated  JobOpening[]
applicationNotes    JobApplicationNote[]
```

### `Department` — add back-relation
```prisma
jobOpenings  JobOpening[]
```

### `Position` — add back-relation
```prisma
jobOpenings  JobOpening[]
```

### `File` — add back-relation
```prisma
cvApplications  JobApplication[]  @relation("cvFile")
```

---

## EventEmitter2 Event Contract

**Event name**: `recruitment.stage_changed`

**Payload interface**:
```typescript
interface StageChangedEvent {
  applicationId: string;
  applicantEmail: string;
  applicantName: string;   // firstName + ' ' + lastName
  jobTitle: string;
  stageName: string;
  emailSubject: string;
  emailBody: string;       // after template variable substitution
}
```

**Template variables** (substituted before emit, not in listener):
- `{{applicant_name}}` → applicant full name
- `{{job_title}}` → job opening title
- `{{stage_name}}` → target stage name
- `{{company_name}}` → from `MailService` config / settings
