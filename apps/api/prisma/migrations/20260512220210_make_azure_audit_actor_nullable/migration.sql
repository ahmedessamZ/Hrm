-- DropForeignKey
ALTER TABLE "azure_audit_logs" DROP CONSTRAINT "azure_audit_logs_actor_admin_id_fkey";

-- AlterTable
ALTER TABLE "azure_audit_logs" ALTER COLUMN "actor_admin_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "azure_audit_logs" ADD CONSTRAINT "azure_audit_logs_actor_admin_id_fkey" FOREIGN KEY ("actor_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
