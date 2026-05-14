-- Add 'probation' value to EmployeeStatus enum
-- PostgreSQL requires ALTER TYPE ... ADD VALUE for native enum extensions
-- BEFORE 'suspended' matches the order declared in schema.prisma
ALTER TYPE "EmployeeStatus" ADD VALUE 'probation' BEFORE 'suspended';
