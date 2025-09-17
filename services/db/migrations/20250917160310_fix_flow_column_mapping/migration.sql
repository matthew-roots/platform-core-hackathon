/*
  Warnings:

  - You are about to drop the column `projectId` on the `flows` table. All the data in the column will be lost.
  - You are about to drop the column `projectTenantId` on the `flows` table. All the data in the column will be lost.
  - You are about to drop the column `tenantId` on the `flows` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "workflow"."flows" DROP CONSTRAINT "flows_projectTenantId_projectId_fkey";

-- DropForeignKey
ALTER TABLE "workflow"."flows" DROP CONSTRAINT "flows_tenantId_fkey";

-- AlterTable
ALTER TABLE "workflow"."flows" DROP COLUMN "projectId",
DROP COLUMN "projectTenantId",
DROP COLUMN "tenantId",
ADD COLUMN     "project_id" UUID,
ADD COLUMN     "project_tenant_id" UUID,
ADD COLUMN     "tenant_id" UUID;

-- AddForeignKey
ALTER TABLE "workflow"."flows" ADD CONSTRAINT "flows_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flows" ADD CONSTRAINT "flows_project_tenant_id_project_id_fkey" FOREIGN KEY ("project_tenant_id", "project_id") REFERENCES "tenant"."projects"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;
