-- Add 'cancelled' value to ApprovalAction enum
ALTER TYPE "ApprovalAction" ADD VALUE IF NOT EXISTS 'cancelled';
