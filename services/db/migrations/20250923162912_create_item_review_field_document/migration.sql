-- CreateEnum
CREATE TYPE "workflow"."ExecutionStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "workflow"."ReviewStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "workflow"."FieldStatus" AS ENUM ('PENDING', 'EXTRACTED', 'REVIEWED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "workflow"."CreatedByType" AS ENUM ('SYSTEM', 'USER', 'AI', 'MANUAL');

-- CreateEnum
CREATE TYPE "workflow"."SourceType" AS ENUM ('DOCUMENT', 'ARTIFACT', 'STEP_EXECUTION', 'WORK_ITEM');

-- CreateEnum
CREATE TYPE "workflow"."DestinationType" AS ENUM ('DOCUMENT', 'ARTIFACT', 'STEP_EXECUTION', 'WORK_ITEM');

-- AlterTable
ALTER TABLE "item"."items" ADD COLUMN     "agent_processing_time" INTEGER,
ADD COLUMN     "agent_summary" TEXT,
ADD COLUMN     "documentVersionId" UUID,
ADD COLUMN     "fieldVersionId" UUID;

-- CreateTable
CREATE TABLE "item"."item_review" (
    "id" UUID NOT NULL,
    "item_organization_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "flow_execution_id" UUID NOT NULL,
    "temporal_activity_id" TEXT,
    "item_number" TEXT NOT NULL,
    "status" "workflow"."ReviewStatus" NOT NULL,
    "agent_name" TEXT NOT NULL,
    "agent_version" TEXT NOT NULL,
    "total_fields" INTEGER NOT NULL,
    "completed_fields" INTEGER NOT NULL,
    "required_fields" INTEGER NOT NULL,
    "fields_need_review" INTEGER NOT NULL,
    "completion_percentage" DOUBLE PRECISION NOT NULL,
    "assigned_to" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "item_review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."field_extraction" (
    "id" UUID NOT NULL,
    "item_review_id" UUID NOT NULL,
    "current_version_id" UUID,
    "temporal_activity_id" TEXT,
    "status" "workflow"."FieldStatus" NOT NULL,
    "requires_review" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_updated" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "field_extraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."field_version" (
    "id" UUID NOT NULL,
    "field_extraction_id" UUID NOT NULL,
    "status" "workflow"."FieldStatus" NOT NULL,
    "value_data" JSONB NOT NULL,
    "confidence_score" DOUBLE PRECISION NOT NULL,
    "parent_version_id" UUID,
    "created_by_type" "workflow"."CreatedByType" NOT NULL,
    "created_by_user" TEXT,
    "temporal_activity_id" TEXT,
    "source_type" TEXT,
    "source_metadata" JSONB,
    "change_reason" TEXT,
    "diff_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "field_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."document" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "current_version_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."document_version" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "source_artifact_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "field_extraction_current_version_id_key" ON "workflow"."field_extraction"("current_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_current_version_id_key" ON "workflow"."document"("current_version_id");

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_fieldVersionId_fkey" FOREIGN KEY ("fieldVersionId") REFERENCES "workflow"."field_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "workflow"."document_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_review" ADD CONSTRAINT "item_review_item_organization_id_item_id_fkey" FOREIGN KEY ("item_organization_id", "item_id") REFERENCES "item"."items"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_review" ADD CONSTRAINT "item_review_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "workflow"."files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."field_extraction" ADD CONSTRAINT "field_extraction_item_review_id_fkey" FOREIGN KEY ("item_review_id") REFERENCES "item"."item_review"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."field_extraction" ADD CONSTRAINT "field_extraction_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "workflow"."field_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."field_version" ADD CONSTRAINT "field_version_field_extraction_id_fkey" FOREIGN KEY ("field_extraction_id") REFERENCES "workflow"."field_extraction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."field_version" ADD CONSTRAINT "field_version_parent_version_id_fkey" FOREIGN KEY ("parent_version_id") REFERENCES "workflow"."field_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."document" ADD CONSTRAINT "document_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "organization"."workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."document" ADD CONSTRAINT "document_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "workflow"."document_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."document_version" ADD CONSTRAINT "document_version_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "workflow"."document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
