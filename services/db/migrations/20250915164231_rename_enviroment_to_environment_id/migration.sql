/*
  Warnings:

  - You are about to drop the column `environment` on the `configurations` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[tenant_id,project_id,name,environment_id,deleted_at]` on the table `configurations` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `environment_id` to the `configurations` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "tenant"."configurations_name_unique";

-- DropIndex
DROP INDEX "tenant"."configurations_tenant_id_project_id_environment_idx";

-- AlterTable
ALTER TABLE "tenant"."configurations" DROP COLUMN "environment",
ADD COLUMN     "environment_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "configurations_tenant_id_project_id_environment_id_idx" ON "tenant"."configurations"("tenant_id", "project_id", "environment_id");

-- CreateIndex
CREATE UNIQUE INDEX "configurations_name_unique" ON "tenant"."configurations"("tenant_id", "project_id", "name", "environment_id", "deleted_at");
