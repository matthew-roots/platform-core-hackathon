/*
  Warnings:

  - You are about to drop the column `status_id` on the `items` table. All the data in the column will be lost.
  - You are about to drop the `item_statuses` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `org_id` to the `items` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `items` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "item"."ItemStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'DEFERRED', 'REVIEW', 'COMPLETE', 'CLOSED', 'FAILED');

-- DropForeignKey
ALTER TABLE "item"."items" DROP CONSTRAINT "items_status_id_fkey";

-- DropIndex
DROP INDEX "item"."items_tenant_id_project_id_display_id_key";

-- DropIndex
DROP INDEX "item"."items_tenant_id_status_id_idx";

-- AlterTable
ALTER TABLE "item"."items" DROP COLUMN "status_id",
ADD COLUMN     "org_id" UUID NOT NULL,
ADD COLUMN     "status" "item"."ItemStatus" NOT NULL;

-- AlterTable
ALTER TABLE "tenant"."files" ADD COLUMN     "itemId" UUID,
ADD COLUMN     "itemTenantId" UUID;

-- DropTable
DROP TABLE "item"."item_statuses";

-- CreateIndex
CREATE INDEX "items_tenant_id_status_idx" ON "item"."items"("tenant_id", "status");

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "tenant"."projects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_last_updated_by_fkey" FOREIGN KEY ("last_updated_by") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "tenant"."orgs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_tags" ADD CONSTRAINT "item_tags_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."project_counters" ADD CONSTRAINT "project_counters_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."project_counters" ADD CONSTRAINT "project_counters_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "tenant"."projects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."files" ADD CONSTRAINT "files_itemTenantId_itemId_fkey" FOREIGN KEY ("itemTenantId", "itemId") REFERENCES "item"."items"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;
