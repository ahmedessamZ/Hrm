-- AlterTable: notifications — change TIMESTAMP(3) to TIMESTAMPTZ to match codebase convention
ALTER TABLE "notifications"
  ALTER COLUMN "created_at" TYPE TIMESTAMPTZ USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ USING "updated_at" AT TIME ZONE 'UTC';

-- AlterTable: notification_reads
ALTER TABLE "notification_reads"
  ALTER COLUMN "read_at" TYPE TIMESTAMPTZ USING "read_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" TYPE TIMESTAMPTZ USING "created_at" AT TIME ZONE 'UTC';

-- AlterTable: device_tokens
ALTER TABLE "device_tokens"
  ALTER COLUMN "last_used_at" TYPE TIMESTAMPTZ USING "last_used_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" TYPE TIMESTAMPTZ USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ USING "updated_at" AT TIME ZONE 'UTC';
