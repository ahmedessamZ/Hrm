-- CreateIndex
CREATE UNIQUE INDEX "device_tokens_employee_id_platform_key" ON "device_tokens"("employee_id", "platform");
