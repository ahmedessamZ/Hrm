# M13 — Data Model

## Enums

### NotificationType
`general` | `request_update` | `announcement` | `system`

### NotificationTargetType
`all` | `department` | `position` | `individual`

### DevicePlatform
`android` | `ios`

---

## Models

### Notification
Represents a broadcast created by an admin.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `title` | String | VarChar(255), NOT NULL | |
| `body` | String | Text, NOT NULL | |
| `type` | NotificationType | NOT NULL, default: `general` | |
| `target_type` | NotificationTargetType | NOT NULL | |
| `target_ids` | Json? | JSONB, nullable | null when `target_type = all` |
| `data` | Json? | JSONB, nullable | arbitrary deep-link metadata |
| `sent_by` | UUID (FK → admins.id) | NOT NULL | |
| `recipients_count` | Int | NOT NULL, default: 0 | updated after fan-out |
| `created_at` | DateTime | Timestamptz, default: now() | no `updated_at` — immutable after creation |

**Indexes:** `@@index([created_at])`
**Relations:** `sender Admin`, `reads NotificationRead[]`
**No soft delete** — notifications are permanent records.

---

### NotificationRead
One record per (notification, employee) pair. Tracks read status.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `notification_id` | UUID (FK → notifications.id) | NOT NULL, CASCADE DELETE | |
| `employee_id` | UUID (FK → employees.id) | NOT NULL, CASCADE DELETE | |
| `read_at` | DateTime? | Timestamptz, nullable | null = unread |
| `created_at` | DateTime | Timestamptz, default: now() | |

**Unique:** `@@unique([notification_id, employee_id])` — one record per pair
**Indexes:** `@@index([employee_id, read_at])`, `@@index([employee_id, created_at])`
**No `updated_at`** — only `read_at` changes.

---

### DeviceToken
One token per (employee, platform) pair. Upsert on registration.

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | |
| `employee_id` | UUID (FK → employees.id) | NOT NULL, CASCADE DELETE | |
| `token` | String | VarChar(255), NOT NULL | FCM registration token |
| `platform` | DevicePlatform | NOT NULL | `android` or `ios` |
| `last_used_at` | DateTime? | Timestamptz, nullable | updated on each successful push |
| `created_at` | DateTime | Timestamptz, default: now() | |
| `updated_at` | DateTime | Timestamptz, @updatedAt | |

**Unique:** `@@unique([employee_id, platform])` — one token per platform per employee
**Stale cleanup:** tokens where `last_used_at < now() - 90d` OR (`last_used_at IS NULL` AND `created_at < now() - 90d`) are deleted by daily cron.

---

## Prisma Schema Additions

```prisma
enum NotificationType {
  general
  request_update
  announcement
  system
}

enum NotificationTargetType {
  all
  department
  position
  individual
}

enum DevicePlatform {
  android
  ios
}

model Notification {
  id               String                   @id @db.Uuid
  title            String                   @db.VarChar(255)
  body             String                   @db.Text
  type             NotificationType         @default(general)
  targetType       NotificationTargetType   @map("target_type")
  targetIds        Json?                    @map("target_ids") @db.JsonB
  data             Json?                    @db.JsonB
  sentBy           String                   @map("sent_by") @db.Uuid
  recipientsCount  Int                      @default(0) @map("recipients_count")
  createdAt        DateTime                 @default(now()) @map("created_at") @db.Timestamptz

  sender           Admin                    @relation(fields: [sentBy], references: [id])
  reads            NotificationRead[]

  @@index([createdAt])
  @@map("notifications")
}

model NotificationRead {
  id              String       @id @db.Uuid
  notificationId  String       @map("notification_id") @db.Uuid
  employeeId      String       @map("employee_id") @db.Uuid
  readAt          DateTime?    @map("read_at") @db.Timestamptz
  createdAt       DateTime     @default(now()) @map("created_at") @db.Timestamptz

  notification    Notification @relation(fields: [notificationId], references: [id], onDelete: Cascade)
  employee        Employee     @relation(fields: [employeeId], references: [id], onDelete: Cascade)

  @@unique([notificationId, employeeId])
  @@index([employeeId, readAt])
  @@index([employeeId, createdAt])
  @@map("notification_reads")
}

model DeviceToken {
  id          String         @id @db.Uuid
  employeeId  String         @map("employee_id") @db.Uuid
  token       String         @db.VarChar(255)
  platform    DevicePlatform
  lastUsedAt  DateTime?      @map("last_used_at") @db.Timestamptz
  createdAt   DateTime       @default(now()) @map("created_at") @db.Timestamptz
  updatedAt   DateTime       @updatedAt @map("updated_at") @db.Timestamptz

  employee    Employee       @relation(fields: [employeeId], references: [id], onDelete: Cascade)

  @@unique([employeeId, platform])
  @@map("device_tokens")
}
```

## Employee Model Additions
Add the following relations to the existing `Employee` model:
```prisma
notificationReads  NotificationRead[]
deviceTokens       DeviceToken[]
```

## Admin Model Additions
Add the following relation to the existing `Admin` model:
```prisma
sentNotifications  Notification[]
```
