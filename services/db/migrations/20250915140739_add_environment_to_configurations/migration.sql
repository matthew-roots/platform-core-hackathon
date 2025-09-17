/*
  Warnings:

  - A unique constraint covering the columns `[tenant_id,project_id,name,environment,deleted_at]` on the table `configurations` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `environment` to the `configurations` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "tenant"."configurations_name_unique";

-- AlterTable
ALTER TABLE "tenant"."configurations" ADD COLUMN     "environment" VARCHAR(50) NOT NULL;

-- CreateIndex
CREATE INDEX "configurations_tenant_id_project_id_environment_idx" ON "tenant"."configurations"("tenant_id", "project_id", "environment");

-- CreateIndex
CREATE UNIQUE INDEX "configurations_name_unique" ON "tenant"."configurations"("tenant_id", "project_id", "name", "environment", "deleted_at");
