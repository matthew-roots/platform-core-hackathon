/*
  Warnings:

  - The primary key for the `workspaces` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `files` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `flows` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `is_active` on the `flows` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[organization_id,name,version,deleted_at]` on the table `flows` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `organization_id` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Added the required column `project_id` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Added the required column `specification` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Added the required column `version` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `created_by` on the `flows` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "organization"."LogLevel" AS ENUM ('DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- DropForeignKey
ALTER TABLE "workflow"."files" DROP CONSTRAINT "files_workspace_id_fkey";

-- AlterTable
ALTER TABLE "item"."items" ADD COLUMN     "flowExecutionId" UUID,
ADD COLUMN     "stepExecutionId" UUID;

-- AlterTable
ALTER TABLE "organization"."workspaces" DROP CONSTRAINT "workspaces_pkey",
ADD CONSTRAINT "workspaces_pkey" PRIMARY KEY ("organization_id", "id");

-- AlterTable
ALTER TABLE "workflow"."files" DROP CONSTRAINT "files_pkey",
ADD CONSTRAINT "files_pkey" PRIMARY KEY ("organization_id", "id");

-- AlterTable
ALTER TABLE "workflow"."flows" DROP CONSTRAINT "flows_pkey",
DROP COLUMN "is_active",
ADD COLUMN     "deleted_at" TIMESTAMPTZ(6),
ADD COLUMN     "deleted_by" UUID,
ADD COLUMN     "organization_id" UUID NOT NULL,
ADD COLUMN     "project_id" UUID NOT NULL,
ADD COLUMN     "specification" JSONB NOT NULL,
ADD COLUMN     "status" VARCHAR(50) NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMPTZ(6),
ADD COLUMN     "updated_by" UUID,
ADD COLUMN     "version" VARCHAR(50) NOT NULL,
DROP COLUMN "created_by",
ADD COLUMN     "created_by" UUID NOT NULL,
ADD CONSTRAINT "flows_pkey" PRIMARY KEY ("organization_id", "id");

-- CreateTable
CREATE TABLE "workflow"."flow_executions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_id" UUID NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "input" JSONB,
    "output" JSONB,
    "error" JSONB,
    "temporal_workflow_id" VARCHAR(255),
    "temporal_run_id" VARCHAR(255),
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,

    CONSTRAINT "flow_executions_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."step_executions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_execution_id" UUID NOT NULL,
    "step_name" VARCHAR(255) NOT NULL,
    "step_type" VARCHAR(100) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "input" JSONB,
    "output" JSONB,
    "error" JSONB,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "step_executions_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "organization"."flow_logs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_id" UUID,
    "flow_execution_id" UUID,
    "step_execution_id" UUID,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "level" "organization"."LogLevel" NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "source" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "context" JSONB,
    "error" JSONB,
    "duration" INTEGER,
    "memoryUsage" INTEGER,
    "cpuUsage" DOUBLE PRECISION,
    "correlation_id" VARCHAR(255),
    "span_id" VARCHAR(255),
    "trace_id" VARCHAR(255),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_logs_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "organization"."log_metrics" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_id" UUID,
    "flow_execution_id" UUID,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metric_type" VARCHAR(100) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" VARCHAR(50),
    "tags" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "log_metrics_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "organization"."log_sessions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_name" VARCHAR(255),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),
    "subscribed_flows" TEXT[],
    "filters" JSONB,
    "log_level" "organization"."LogLevel" NOT NULL DEFAULT 'INFO',
    "auto_scroll" BOOLEAN NOT NULL DEFAULT true,
    "show_timestamp" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "log_sessions_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."documents" (
    "id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_execution_id" UUID NOT NULL,
    "step_execution_id" UUID,
    "external_id" VARCHAR(255),
    "type" VARCHAR(100) NOT NULL,
    "name" VARCHAR(500) NOT NULL,
    "mime_type" VARCHAR(100),
    "size" BIGINT,
    "storage_uri" TEXT,
    "content" TEXT,
    "status" VARCHAR(50) NOT NULL DEFAULT 'pending',
    "page_count" INTEGER,
    "language" VARCHAR(10),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "documents_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."fields" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "key" VARCHAR(255) NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "value" JSONB NOT NULL,
    "confidence" DOUBLE PRECISION,
    "bounding_box" JSONB,
    "page_number" INTEGER,
    "is_valid" BOOLEAN NOT NULL DEFAULT true,
    "validation_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "extracted_at" TIMESTAMPTZ(6),
    "validated_at" TIMESTAMPTZ(6),

    CONSTRAINT "fields_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."artifacts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "item_id" UUID,
    "document_id" UUID,
    "flow_execution_id" UUID,
    "step_execution_id" UUID,
    "type" VARCHAR(100) NOT NULL,
    "storage_type" VARCHAR(50) NOT NULL,
    "uri" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "metadata" JSONB,
    "mime_type" VARCHAR(100),
    "encoding" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),
    "accessed_at" TIMESTAMPTZ(6),
    "access_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "artifacts_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."checkpoints" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_execution_id" UUID NOT NULL,
    "step_execution_id" UUID,
    "run_id" VARCHAR(255) NOT NULL,
    "sequence_number" INTEGER NOT NULL,
    "state" JSONB NOT NULL,
    "artifact_ids" TEXT[],
    "metadata" JSONB,
    "is_restore_point" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "restored_at" TIMESTAMPTZ(6),

    CONSTRAINT "checkpoints_pkey" PRIMARY KEY ("flow_execution_id","id")
);

-- CreateIndex
CREATE INDEX "flow_executions_status_started_at_idx" ON "workflow"."flow_executions"("status", "started_at");

-- CreateIndex
CREATE INDEX "flow_executions_temporal_workflow_id_idx" ON "workflow"."flow_executions"("temporal_workflow_id");

-- CreateIndex
CREATE INDEX "flow_executions_organization_id_flow_id_idx" ON "workflow"."flow_executions"("organization_id", "flow_id");

-- CreateIndex
CREATE INDEX "step_executions_flow_execution_id_idx" ON "workflow"."step_executions"("flow_execution_id");

-- CreateIndex
CREATE INDEX "step_executions_step_name_status_idx" ON "workflow"."step_executions"("step_name", "status");

-- CreateIndex
CREATE INDEX "step_executions_organization_id_idx" ON "workflow"."step_executions"("organization_id");

-- CreateIndex
CREATE INDEX "flow_logs_category_timestamp_idx" ON "organization"."flow_logs"("category", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_correlation_id_idx" ON "organization"."flow_logs"("correlation_id");

-- CreateIndex
CREATE INDEX "flow_logs_flow_execution_id_timestamp_idx" ON "organization"."flow_logs"("flow_execution_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_flow_id_timestamp_idx" ON "organization"."flow_logs"("flow_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_level_timestamp_idx" ON "organization"."flow_logs"("level", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_step_execution_id_timestamp_idx" ON "organization"."flow_logs"("step_execution_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_organization_id_timestamp_idx" ON "organization"."flow_logs"("organization_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_trace_id_span_id_idx" ON "organization"."flow_logs"("trace_id", "span_id");

-- CreateIndex
CREATE INDEX "log_metrics_flow_execution_id_metric_type_timestamp_idx" ON "organization"."log_metrics"("flow_execution_id", "metric_type", "timestamp");

-- CreateIndex
CREATE INDEX "log_metrics_flow_id_metric_type_timestamp_idx" ON "organization"."log_metrics"("flow_id", "metric_type", "timestamp");

-- CreateIndex
CREATE INDEX "log_metrics_metric_type_name_timestamp_idx" ON "organization"."log_metrics"("metric_type", "name", "timestamp");

-- CreateIndex
CREATE INDEX "log_metrics_organization_id_timestamp_idx" ON "organization"."log_metrics"("organization_id", "timestamp");

-- CreateIndex
CREATE INDEX "log_sessions_is_active_started_at_idx" ON "organization"."log_sessions"("is_active", "started_at");

-- CreateIndex
CREATE INDEX "log_sessions_organization_id_user_id_idx" ON "organization"."log_sessions"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "documents_item_id_type_idx" ON "workflow"."documents"("item_id", "type");

-- CreateIndex
CREATE INDEX "documents_organization_id_status_idx" ON "workflow"."documents"("organization_id", "status");

-- CreateIndex
CREATE INDEX "documents_flow_execution_id_idx" ON "workflow"."documents"("flow_execution_id");

-- CreateIndex
CREATE INDEX "documents_created_at_idx" ON "workflow"."documents"("created_at");

-- CreateIndex
CREATE INDEX "documents_organization_id_status_processed_at_idx" ON "workflow"."documents"("organization_id", "status", "processed_at");

-- CreateIndex
CREATE INDEX "documents_flow_execution_id_step_execution_id_created_at_idx" ON "workflow"."documents"("flow_execution_id", "step_execution_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "documents_item_id_external_id_key" ON "workflow"."documents"("item_id", "external_id");

-- CreateIndex
CREATE INDEX "fields_item_id_idx" ON "workflow"."fields"("item_id");

-- CreateIndex
CREATE INDEX "fields_document_id_type_idx" ON "workflow"."fields"("document_id", "type");

-- CreateIndex
CREATE INDEX "fields_organization_id_key_idx" ON "workflow"."fields"("organization_id", "key");

-- CreateIndex
CREATE INDEX "fields_organization_id_key_type_idx" ON "workflow"."fields"("organization_id", "key", "type");

-- CreateIndex
CREATE UNIQUE INDEX "fields_document_id_key_key" ON "workflow"."fields"("document_id", "key");

-- CreateIndex
CREATE INDEX "artifacts_organization_id_type_idx" ON "workflow"."artifacts"("organization_id", "type");

-- CreateIndex
CREATE INDEX "artifacts_uri_idx" ON "workflow"."artifacts"("uri");

-- CreateIndex
CREATE INDEX "artifacts_flow_execution_id_idx" ON "workflow"."artifacts"("flow_execution_id");

-- CreateIndex
CREATE INDEX "artifacts_created_at_idx" ON "workflow"."artifacts"("created_at");

-- CreateIndex
CREATE INDEX "artifacts_expires_at_idx" ON "workflow"."artifacts"("expires_at");

-- CreateIndex
CREATE INDEX "artifacts_checksum_idx" ON "workflow"."artifacts"("checksum");

-- CreateIndex
CREATE INDEX "checkpoints_run_id_idx" ON "workflow"."checkpoints"("run_id");

-- CreateIndex
CREATE INDEX "checkpoints_flow_execution_id_created_at_idx" ON "workflow"."checkpoints"("flow_execution_id", "created_at");

-- CreateIndex
CREATE INDEX "checkpoints_is_restore_point_created_at_idx" ON "workflow"."checkpoints"("is_restore_point", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "checkpoints_flow_execution_id_sequence_number_key" ON "workflow"."checkpoints"("flow_execution_id", "sequence_number");

-- CreateIndex
CREATE INDEX "flows_organization_id_project_id_idx" ON "workflow"."flows"("organization_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "flows_organization_id_name_version_deleted_at_key" ON "workflow"."flows"("organization_id", "name", "version", "deleted_at");

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_organization_id_flowExecutionId_fkey" FOREIGN KEY ("organization_id", "flowExecutionId") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_organization_id_stepExecutionId_fkey" FOREIGN KEY ("organization_id", "stepExecutionId") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flow_executions" ADD CONSTRAINT "flow_executions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flow_executions" ADD CONSTRAINT "flow_executions_organization_id_flow_id_fkey" FOREIGN KEY ("organization_id", "flow_id") REFERENCES "workflow"."flows"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."step_executions" ADD CONSTRAINT "step_executions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."step_executions" ADD CONSTRAINT "step_executions_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."flow_logs" ADD CONSTRAINT "flow_logs_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."flow_logs" ADD CONSTRAINT "flow_logs_organization_id_flow_id_fkey" FOREIGN KEY ("organization_id", "flow_id") REFERENCES "workflow"."flows"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."flow_logs" ADD CONSTRAINT "flow_logs_organization_id_step_execution_id_fkey" FOREIGN KEY ("organization_id", "step_execution_id") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."log_metrics" ADD CONSTRAINT "log_metrics_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."log_metrics" ADD CONSTRAINT "log_metrics_organization_id_flow_id_fkey" FOREIGN KEY ("organization_id", "flow_id") REFERENCES "workflow"."flows"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_organization_id_workspace_id_fkey" FOREIGN KEY ("organization_id", "workspace_id") REFERENCES "organization"."workspaces"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "item"."items"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_step_execution_id_fkey" FOREIGN KEY ("organization_id", "step_execution_id") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."fields" ADD CONSTRAINT "fields_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "workflow"."documents"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."fields" ADD CONSTRAINT "fields_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "item"."items"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "workflow"."documents"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_organization_id_step_execution_id_fkey" FOREIGN KEY ("organization_id", "step_execution_id") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."checkpoints" ADD CONSTRAINT "checkpoints_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."checkpoints" ADD CONSTRAINT "checkpoints_organization_id_step_execution_id_fkey" FOREIGN KEY ("organization_id", "step_execution_id") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flows" ADD CONSTRAINT "flows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flows" ADD CONSTRAINT "flows_organization_id_project_id_fkey" FOREIGN KEY ("organization_id", "project_id") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
