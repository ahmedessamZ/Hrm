-- Rename 'employee' to 'individual' and add 'position' to NotificationTargetType enum
ALTER TYPE "NotificationTargetType" RENAME VALUE 'employee' TO 'individual';
ALTER TYPE "NotificationTargetType" ADD VALUE 'position';
