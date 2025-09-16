/*
  Warnings:

  - You are about to drop the column `checksum` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `original_filename` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `page_count` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `processed_at` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `status` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `storage_uri` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `uploaded_at` on the `files` table. All the data in the column will be lost.
  - You are about to drop the column `workflow_run_id` on the `files` table. All the data in the column will be lost.
  - You are about to alter the column `filename` on the `files` table. The data in that column could be lost. The data in that column will be cast from `VarChar(500)` to `VarChar(255)`.
  - Added the required column `created_by` to the `files` table without a default value. This is not possible if the table is not empty.
  - Added the required column `org_id` to the `files` table without a default value. This is not possible if the table is not empty.
  - Added the required column `storage_id` to the `files` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "tenant"."files_status_idx";

-- DropIndex
DROP INDEX "tenant"."files_uploaded_at_idx";

-- AlterTable
ALTER TABLE "tenant"."files" DROP COLUMN "checksum",
DROP COLUMN "original_filename",
DROP COLUMN "page_count",
DROP COLUMN "processed_at",
DROP COLUMN "status",
DROP COLUMN "storage_uri",
DROP COLUMN "uploaded_at",
DROP COLUMN "workflow_run_id",
ADD COLUMN     "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "created_by" UUID NOT NULL,
ADD COLUMN     "deleted_at" TIMESTAMPTZ(6),
ADD COLUMN     "deleted_by" UUID,
ADD COLUMN     "org_id" UUID NOT NULL,
ADD COLUMN     "storage_id" TEXT NOT NULL,
ALTER COLUMN "filename" SET DATA TYPE VARCHAR(255);

-- CreateIndex
CREATE INDEX "files_org_id_idx" ON "tenant"."files"("org_id");

-- CreateIndex
CREATE INDEX "files_created_at_idx" ON "tenant"."files"("created_at");

-- CreateIndex
CREATE INDEX "files_deleted_at_idx" ON "tenant"."files"("deleted_at");

-- AddForeignKey
ALTER TABLE "tenant"."files" ADD CONSTRAINT "files_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "tenant"."orgs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
