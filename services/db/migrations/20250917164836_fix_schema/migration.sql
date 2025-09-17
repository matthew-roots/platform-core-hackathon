/*
  Warnings:

  - A unique constraint covering the columns `[tenant_id,name,version,deleted_at]` on the table `flows` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `specification` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Added the required column `version` to the `flows` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "workflow"."flows" ADD COLUMN     "deleted_at" TIMESTAMPTZ(6),
ADD COLUMN     "deleted_by" VARCHAR(255),
ADD COLUMN     "specification" JSONB NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMPTZ(6),
ADD COLUMN     "updated_by" VARCHAR(255),
ADD COLUMN     "version" VARCHAR(50) NOT NULL;

-- CreateIndex
CREATE INDEX "flows_tenant_id_project_id_idx" ON "workflow"."flows"("tenant_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "flows_tenant_id_name_version_deleted_at_key" ON "workflow"."flows"("tenant_id", "name", "version", "deleted_at");
