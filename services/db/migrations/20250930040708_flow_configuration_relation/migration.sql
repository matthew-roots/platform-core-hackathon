/*
  Warnings:

  - You are about to drop the column `configuration` on the `flows` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "workflow"."configurations" ADD COLUMN     "flow_id" UUID;

-- AlterTable
ALTER TABLE "workflow"."flows" DROP COLUMN "configuration";

-- CreateIndex
CREATE INDEX "configurations_organization_id_flow_id_idx" ON "workflow"."configurations"("organization_id", "flow_id");

-- AddForeignKey
ALTER TABLE "workflow"."configurations" ADD CONSTRAINT "configurations_organization_id_flow_id_fkey" FOREIGN KEY ("organization_id", "flow_id") REFERENCES "workflow"."flows"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
