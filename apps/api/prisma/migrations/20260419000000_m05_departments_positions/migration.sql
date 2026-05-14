-- AlterTable: departments (add M05 columns)
ALTER TABLE "departments" ADD COLUMN     "description" TEXT,
ADD COLUMN     "parent_id" UUID,
ADD COLUMN     "deleted_at" TIMESTAMP(3);

-- AlterTable: positions (add M05 columns)
ALTER TABLE "positions" ADD COLUMN     "description" TEXT,
ADD COLUMN     "deleted_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "departments_parent_id_idx" ON "departments"("parent_id");

-- CreateIndex
CREATE INDEX "departments_deleted_at_idx" ON "departments"("deleted_at");

-- CreateIndex
CREATE INDEX "positions_deleted_at_idx" ON "positions"("deleted_at");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
