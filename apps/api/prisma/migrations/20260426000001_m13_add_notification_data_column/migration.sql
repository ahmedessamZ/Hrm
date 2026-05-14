-- Add optional data (JSONB) column to notifications for FCM custom payload persistence
ALTER TABLE "notifications" ADD COLUMN "data" JSONB;
