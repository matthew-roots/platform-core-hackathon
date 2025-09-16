/*
  Warnings:

  - A unique constraint covering the columns `[id]` on the table `items` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `flow_execution_id` to the `items` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "tenant"."LogLevel" AS ENUM ('DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- AlterTable
ALTER TABLE "item"."item_tags" ADD COLUMN     "deleted_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "item"."items" ADD COLUMN     "external_id" VARCHAR(255),
ADD COLUMN     "flow_execution_id" UUID NOT NULL,
ADD COLUMN     "processed_at" TIMESTAMPTZ(6),
ADD COLUMN     "step_execution_id" UUID,
ADD COLUMN     "type" VARCHAR(100);

-- CreateTable
CREATE TABLE "tenant"."flow_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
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

    CONSTRAINT "flow_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."step_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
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

    CONSTRAINT "step_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."flow_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "flow_id" UUID,
    "flow_execution_id" UUID,
    "step_execution_id" UUID,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "level" "tenant"."LogLevel" NOT NULL,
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
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."flows" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "version" VARCHAR(50) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "definition" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "flows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."log_metrics" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "flow_id" UUID,
    "flow_execution_id" UUID,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metric_type" VARCHAR(100) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" VARCHAR(50),
    "tags" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "log_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."log_sessions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_name" VARCHAR(255),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),
    "subscribed_flows" TEXT[],
    "filters" JSONB,
    "log_level" "tenant"."LogLevel" NOT NULL DEFAULT 'INFO',
    "auto_scroll" BOOLEAN NOT NULL DEFAULT true,
    "show_timestamp" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "log_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."documents" (
    "id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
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

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."fields" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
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

    CONSTRAINT "fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."artifacts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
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

    CONSTRAINT "artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."checkpoints" (
    "id" UUID NOT NULL,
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

    CONSTRAINT "checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flow_executions_status_started_at_idx" ON "tenant"."flow_executions"("status", "started_at");

-- CreateIndex
CREATE INDEX "flow_executions_temporal_workflow_id_idx" ON "tenant"."flow_executions"("temporal_workflow_id");

-- CreateIndex
CREATE INDEX "flow_executions_tenant_id_flow_id_idx" ON "tenant"."flow_executions"("tenant_id", "flow_id");

-- CreateIndex
CREATE INDEX "step_executions_flow_execution_id_idx" ON "tenant"."step_executions"("flow_execution_id");

-- CreateIndex
CREATE INDEX "step_executions_step_name_status_idx" ON "tenant"."step_executions"("step_name", "status");

-- CreateIndex
CREATE INDEX "step_executions_tenant_id_idx" ON "tenant"."step_executions"("tenant_id");

-- CreateIndex
CREATE INDEX "flow_logs_category_timestamp_idx" ON "tenant"."flow_logs"("category", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_correlation_id_idx" ON "tenant"."flow_logs"("correlation_id");

-- CreateIndex
CREATE INDEX "flow_logs_flow_execution_id_timestamp_idx" ON "tenant"."flow_logs"("flow_execution_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_flow_id_timestamp_idx" ON "tenant"."flow_logs"("flow_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_level_timestamp_idx" ON "tenant"."flow_logs"("level", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_step_execution_id_timestamp_idx" ON "tenant"."flow_logs"("step_execution_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_tenant_id_timestamp_idx" ON "tenant"."flow_logs"("tenant_id", "timestamp");

-- CreateIndex
CREATE INDEX "flow_logs_trace_id_span_id_idx" ON "tenant"."flow_logs"("trace_id", "span_id");

-- CreateIndex
CREATE INDEX "flows_tenant_id_project_id_idx" ON "tenant"."flows"("tenant_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "flows_tenant_id_name_version_deleted_at_key" ON "tenant"."flows"("tenant_id", "name", "version", "deleted_at");

-- CreateIndex
CREATE INDEX "log_metrics_flow_execution_id_metric_type_timestamp_idx" ON "tenant"."log_metrics"("flow_execution_id", "metric_type", "timestamp");

-- CreateIndex
CREATE INDEX "log_metrics_flow_id_metric_type_timestamp_idx" ON "tenant"."log_metrics"("flow_id", "metric_type", "timestamp");

-- CreateIndex
CREATE INDEX "log_metrics_metric_type_name_timestamp_idx" ON "tenant"."log_metrics"("metric_type", "name", "timestamp");

-- CreateIndex
CREATE INDEX "log_metrics_tenant_id_timestamp_idx" ON "tenant"."log_metrics"("tenant_id", "timestamp");

-- CreateIndex
CREATE INDEX "log_sessions_is_active_started_at_idx" ON "tenant"."log_sessions"("is_active", "started_at");

-- CreateIndex
CREATE INDEX "log_sessions_tenant_id_user_id_idx" ON "tenant"."log_sessions"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "documents_item_id_type_idx" ON "workflow"."documents"("item_id", "type");

-- CreateIndex
CREATE INDEX "documents_tenant_id_status_idx" ON "workflow"."documents"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "documents_flow_execution_id_idx" ON "workflow"."documents"("flow_execution_id");

-- CreateIndex
CREATE INDEX "documents_created_at_idx" ON "workflow"."documents"("created_at");

-- CreateIndex
CREATE INDEX "documents_tenant_id_status_processed_at_idx" ON "workflow"."documents"("tenant_id", "status", "processed_at");

-- CreateIndex
CREATE INDEX "documents_flow_execution_id_step_execution_id_created_at_idx" ON "workflow"."documents"("flow_execution_id", "step_execution_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "documents_item_id_external_id_key" ON "workflow"."documents"("item_id", "external_id");

-- CreateIndex
CREATE INDEX "fields_item_id_idx" ON "workflow"."fields"("item_id");

-- CreateIndex
CREATE INDEX "fields_document_id_type_idx" ON "workflow"."fields"("document_id", "type");

-- CreateIndex
CREATE INDEX "fields_tenant_id_key_idx" ON "workflow"."fields"("tenant_id", "key");

-- CreateIndex
CREATE INDEX "fields_tenant_id_key_type_idx" ON "workflow"."fields"("tenant_id", "key", "type");

-- CreateIndex
CREATE UNIQUE INDEX "fields_document_id_key_key" ON "workflow"."fields"("document_id", "key");

-- CreateIndex
CREATE INDEX "artifacts_tenant_id_type_idx" ON "workflow"."artifacts"("tenant_id", "type");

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
CREATE UNIQUE INDEX "items_id_key" ON "item"."items"("id");

-- CreateIndex
CREATE INDEX "items_flow_execution_id_idx" ON "item"."items"("flow_execution_id");

-- CreateIndex
CREATE INDEX "items_step_execution_id_idx" ON "item"."items"("step_execution_id");

-- CreateIndex
CREATE INDEX "items_created_at_idx" ON "item"."items"("created_at");

-- CreateIndex
CREATE INDEX "items_status_processed_at_idx" ON "item"."items"("status", "processed_at");

-- CreateIndex
CREATE INDEX "items_tenant_id_type_status_created_at_idx" ON "item"."items"("tenant_id", "type", "status", "created_at");

-- CreateIndex
CREATE INDEX "items_flow_execution_id_step_execution_id_created_at_idx" ON "item"."items"("flow_execution_id", "step_execution_id", "created_at");

-- AddForeignKey
ALTER TABLE "tenant"."flow_executions" ADD CONSTRAINT "flow_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."flow_executions" ADD CONSTRAINT "flow_executions_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "tenant"."flows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."step_executions" ADD CONSTRAINT "step_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."step_executions" ADD CONSTRAINT "step_executions_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."flow_logs" ADD CONSTRAINT "flow_logs_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."flow_logs" ADD CONSTRAINT "flow_logs_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "tenant"."flows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."flow_logs" ADD CONSTRAINT "flow_logs_step_execution_id_fkey" FOREIGN KEY ("step_execution_id") REFERENCES "tenant"."step_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."flows" ADD CONSTRAINT "flows_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."flows" ADD CONSTRAINT "flows_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "tenant"."projects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."log_metrics" ADD CONSTRAINT "log_metrics_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."log_metrics" ADD CONSTRAINT "log_metrics_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "tenant"."flows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_step_execution_id_fkey" FOREIGN KEY ("step_execution_id") REFERENCES "tenant"."step_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"."items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_step_execution_id_fkey" FOREIGN KEY ("step_execution_id") REFERENCES "tenant"."step_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."fields" ADD CONSTRAINT "fields_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "workflow"."documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."fields" ADD CONSTRAINT "fields_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"."items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "workflow"."documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."artifacts" ADD CONSTRAINT "artifacts_step_execution_id_fkey" FOREIGN KEY ("step_execution_id") REFERENCES "tenant"."step_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."checkpoints" ADD CONSTRAINT "checkpoints_flow_execution_id_fkey" FOREIGN KEY ("flow_execution_id") REFERENCES "tenant"."flow_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."checkpoints" ADD CONSTRAINT "checkpoints_step_execution_id_fkey" FOREIGN KEY ("step_execution_id") REFERENCES "tenant"."step_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
