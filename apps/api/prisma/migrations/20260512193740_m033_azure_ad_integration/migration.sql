-- CreateEnum
CREATE TYPE "AzureOperation" AS ENUM ('provision_user', 'assign_licenses', 'remove_licenses', 'update_manager', 'remove_manager', 'deactivate_user', 'configure_forwarding', 'reassign_direct_reports', 'update_settings', 'test_connection', 'sso_login_success', 'sso_login_failed_unmatched');

-- CreateTable
CREATE TABLE "azure_user_mappings" (
    "id" UUID NOT NULL,
    "employee_id" UUID,
    "admin_id" UUID,
    "azure_object_id" VARCHAR(36) NOT NULL,
    "azure_upn" VARCHAR(255) NOT NULL,
    "last_synced_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "azure_user_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_blacklist" (
    "jti" VARCHAR(36) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_blacklist_pkey" PRIMARY KEY ("jti")
);

-- CreateTable
CREATE TABLE "azure_audit_logs" (
    "id" UUID NOT NULL,
    "actor_admin_id" UUID NOT NULL,
    "mapping_id" UUID,
    "target_upn" VARCHAR(255) NOT NULL,
    "operation" "AzureOperation" NOT NULL,
    "details" JSONB,
    "graph_request_id" VARCHAR(64),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "azure_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "azure_user_mappings_employee_id_key" ON "azure_user_mappings"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "azure_user_mappings_admin_id_key" ON "azure_user_mappings"("admin_id");

-- CreateIndex
CREATE UNIQUE INDEX "azure_user_mappings_azure_object_id_key" ON "azure_user_mappings"("azure_object_id");

-- CreateIndex
CREATE INDEX "azure_user_mappings_azure_upn_idx" ON "azure_user_mappings"("azure_upn");

-- CreateIndex
CREATE INDEX "token_blacklist_expires_at_idx" ON "token_blacklist"("expires_at");

-- CreateIndex
CREATE INDEX "azure_audit_logs_actor_admin_id_idx" ON "azure_audit_logs"("actor_admin_id");

-- CreateIndex
CREATE INDEX "azure_audit_logs_mapping_id_idx" ON "azure_audit_logs"("mapping_id");

-- CreateIndex
CREATE INDEX "azure_audit_logs_operation_idx" ON "azure_audit_logs"("operation");

-- CreateIndex
CREATE INDEX "azure_audit_logs_created_at_idx" ON "azure_audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "azure_user_mappings" ADD CONSTRAINT "azure_user_mappings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "azure_user_mappings" ADD CONSTRAINT "azure_user_mappings_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "azure_audit_logs" ADD CONSTRAINT "azure_audit_logs_actor_admin_id_fkey" FOREIGN KEY ("actor_admin_id") REFERENCES "admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "azure_audit_logs" ADD CONSTRAINT "azure_audit_logs_mapping_id_fkey" FOREIGN KEY ("mapping_id") REFERENCES "azure_user_mappings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
