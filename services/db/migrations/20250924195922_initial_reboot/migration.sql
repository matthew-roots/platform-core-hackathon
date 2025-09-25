-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "identity";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "item";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "organization";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "permissions";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "workflow";

-- CreateEnum
CREATE TYPE "workflow"."FileStatus" AS ENUM ('UPLOADING', 'UPLOADED', 'PROCESSING', 'PROCESSED', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "workflow"."FileCategory" AS ENUM ('KNOWLEDGE', 'CONTEXT', 'HELPER', 'DOCUMENT_PROCESSING');

-- CreateEnum
CREATE TYPE "identity"."UserStatus" AS ENUM ('INVITED', 'ACTIVE', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "organization"."LogLevel" AS ENUM ('DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- CreateEnum
CREATE TYPE "workflow"."EventSource" AS ENUM ('GRAPH_MESSAGE', 'STORAGE_SFTP', 'HTTP_DIRECT');

-- CreateEnum
CREATE TYPE "workflow"."MatchOperator" AS ENUM ('EQUALS', 'CONTAINS', 'REGEX', 'STARTS_WITH', 'ENDS_WITH');

-- CreateEnum
CREATE TYPE "item"."ItemStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'DEFERRED', 'REVIEW', 'COMPLETE', 'CLOSED', 'FAILED');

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

-- CreateTable
CREATE TABLE "identity"."api_keys" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "api_key_prefix" VARCHAR(8) NOT NULL,
    "api_key_hash" VARCHAR(60) NOT NULL,
    "project_ids" TEXT[],
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "permissions"."api_key_permissions" (
    "api_key_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "api_key_permissions_pkey" PRIMARY KEY ("api_key_id","organization_id","permission_id")
);

-- CreateTable
CREATE TABLE "permissions"."api_key_roles" (
    "api_key_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "api_key_roles_pkey" PRIMARY KEY ("api_key_id","organization_id","role_id")
);

-- CreateTable
CREATE TABLE "identity"."identity_providers" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "domain_hint" VARCHAR(255) NOT NULL,
    "hostnames" TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "identity_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions"."permissions" (
    "id" UUID NOT NULL,
    "scope" VARCHAR(255) NOT NULL,
    "action" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions"."roles" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions"."role_permissions" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "organization_id" UUID,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id","role_id","permission_id")
);

-- CreateTable
CREATE TABLE "identity"."users" (
    "id" UUID NOT NULL,
    "first_name" VARCHAR(255),
    "last_name" VARCHAR(255),
    "email" VARCHAR(255) NOT NULL,
    "status" "identity"."UserStatus" NOT NULL DEFAULT 'INVITED',
    "activated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."user_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "identity_provider_id" UUID NOT NULL,
    "identity_provider_user_id" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions"."user_organization_permissions" (
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "user_organization_permissions_pkey" PRIMARY KEY ("user_id","organization_id","permission_id")
);

-- CreateTable
CREATE TABLE "permissions"."user_organization_roles" (
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "user_organization_roles_pkey" PRIMARY KEY ("user_id","organization_id","role_id")
);

-- CreateTable
CREATE TABLE "organization"."organizations" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization"."projects" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "organization"."project_users" (
    "organization_id" UUID NOT NULL,
    "project_ids" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "project_users_pkey" PRIMARY KEY ("organization_id","project_ids","user_id")
);

-- CreateTable
CREATE TABLE "item"."items" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "display_id" INTEGER NOT NULL,
    "project_id" UUID NOT NULL,
    "assigned_to" UUID NOT NULL,
    "assigned_by" UUID NOT NULL,
    "last_updated_by" UUID NOT NULL,
    "status" "item"."ItemStatus" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "flowExecutionId" UUID,
    "stepExecutionId" UUID,
    "fieldVersionId" UUID,
    "documentVersionId" UUID,
    "agent_summary" TEXT,
    "agent_processing_time" INTEGER,

    CONSTRAINT "items_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "item"."item_tags" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "value" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "item_tags_pkey" PRIMARY KEY ("organization_id","id")
);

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
CREATE TABLE "workflow"."document_version" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "source_artifact_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "documentOrganizationId" UUID,

    CONSTRAINT "document_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item"."project_counters" (
    "organization_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "project_counters_pkey" PRIMARY KEY ("organization_id","project_id")
);

-- CreateTable
CREATE TABLE "workflow"."configurations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "environment_id" UUID NOT NULL,
    "description" VARCHAR(1000),
    "value" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "configurations_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "organization"."workspaces" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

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
CREATE TABLE "workflow"."files" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(255) NOT NULL,
    "file_size" BIGINT NOT NULL,
    "file_category" "workflow"."FileCategory" NOT NULL,
    "storage_id" TEXT NOT NULL,
    "itemOrganizationId" UUID,
    "itemId" UUID,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "files_pkey" PRIMARY KEY ("organization_id","id")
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
    "workspaceId" UUID,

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

-- CreateTable
CREATE TABLE "workflow"."schedules" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "flow_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "temporal_name" VARCHAR(255),
    "configuration" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."flows" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "version" VARCHAR(50) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "specification" JSONB NOT NULL,
    "category" VARCHAR(255),
    "configuration" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "flows_pkey" PRIMARY KEY ("organization_id","id")
);

-- CreateTable
CREATE TABLE "workflow"."trigger_rules" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workflow_id" UUID NOT NULL,
    "event_source" "workflow"."EventSource" NOT NULL,
    "event_type" VARCHAR(255),
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "trigger_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."trigger_rule_matchers" (
    "id" UUID NOT NULL,
    "trigger_rule_id" UUID NOT NULL,
    "field" VARCHAR(255) NOT NULL,
    "operator" "workflow"."MatchOperator" NOT NULL,
    "value" TEXT NOT NULL,
    "case_sensitive" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "trigger_rule_matchers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IX_api_key_Lookup" ON "identity"."api_keys"("deleted_at", "api_key_prefix", "api_key_hash");

-- CreateIndex
CREATE INDEX "IX_api_keys_organization" ON "identity"."api_keys"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "identity_providers_domain_hint_unique" ON "identity"."identity_providers"("domain_hint", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "identity_providers_hostnames_unique" ON "identity"."identity_providers"("hostnames", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_scope_action_key" ON "permissions"."permissions"("scope", "action");

-- CreateIndex
CREATE UNIQUE INDEX "roles_organization_id_id_key" ON "permissions"."roles"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_organization_id_role_id_permission_id_key" ON "permissions"."role_permissions"("organization_id", "role_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_status_deleted_at_key" ON "identity"."users"("email", "status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_identities_identity_provider_user_id_key" ON "identity"."user_identities"("identity_provider_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_identities_identity_provider_id_identity_provider_user_key" ON "identity"."user_identities"("identity_provider_id", "identity_provider_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_name_unique" ON "organization"."organizations"("name", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "projects_name_unique" ON "organization"."projects"("organization_id", "name", "deleted_at");

-- CreateIndex
CREATE INDEX "project_users_organization_id_project_ids_idx" ON "organization"."project_users"("organization_id", "project_ids");

-- CreateIndex
CREATE INDEX "project_users_user_id_idx" ON "organization"."project_users"("user_id");

-- CreateIndex
CREATE INDEX "items_organization_id_project_id_idx" ON "item"."items"("organization_id", "project_id");

-- CreateIndex
CREATE INDEX "items_organization_id_status_idx" ON "item"."items"("organization_id", "status");

-- CreateIndex
CREATE INDEX "items_organization_id_assigned_to_idx" ON "item"."items"("organization_id", "assigned_to");

-- CreateIndex
CREATE INDEX "items_deleted_at_idx" ON "item"."items"("deleted_at");

-- CreateIndex
CREATE INDEX "item_tags_organization_id_item_id_idx" ON "item"."item_tags"("organization_id", "item_id");

-- CreateIndex
CREATE INDEX "item_tags_value_idx" ON "item"."item_tags"("value");

-- CreateIndex
CREATE UNIQUE INDEX "field_extraction_current_version_id_key" ON "workflow"."field_extraction"("current_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_version_documentOrganizationId_document_id_key" ON "workflow"."document_version"("documentOrganizationId", "document_id");

-- CreateIndex
CREATE INDEX "configurations_organization_id_project_id_idx" ON "workflow"."configurations"("organization_id", "project_id");

-- CreateIndex
CREATE INDEX "configurations_organization_id_project_id_environment_id_idx" ON "workflow"."configurations"("organization_id", "project_id", "environment_id");

-- CreateIndex
CREATE UNIQUE INDEX "configurations_name_unique" ON "workflow"."configurations"("organization_id", "project_id", "name", "environment_id", "deleted_at");

-- CreateIndex
CREATE INDEX "workspaces_organization_id_idx" ON "organization"."workspaces"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_organization_id_name_key" ON "organization"."workspaces"("organization_id", "name");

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
CREATE INDEX "files_workspace_id_idx" ON "workflow"."files"("workspace_id");

-- CreateIndex
CREATE INDEX "files_organization_id_idx" ON "workflow"."files"("organization_id");

-- CreateIndex
CREATE INDEX "files_file_category_idx" ON "workflow"."files"("file_category");

-- CreateIndex
CREATE INDEX "files_created_at_idx" ON "workflow"."files"("created_at");

-- CreateIndex
CREATE INDEX "files_deleted_at_idx" ON "workflow"."files"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "files_id_key" ON "workflow"."files"("id");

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
CREATE UNIQUE INDEX "documents_id_key" ON "workflow"."documents"("id");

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
CREATE INDEX "schedules_flow_id_idx" ON "workflow"."schedules"("flow_id");

-- CreateIndex
CREATE INDEX "schedules_is_active_idx" ON "workflow"."schedules"("is_active");

-- CreateIndex
CREATE INDEX "schedules_temporal_name_idx" ON "workflow"."schedules"("temporal_name");

-- CreateIndex
CREATE INDEX "schedules_deleted_at_idx" ON "workflow"."schedules"("deleted_at");

-- CreateIndex
CREATE INDEX "flows_organization_id_project_id_idx" ON "workflow"."flows"("organization_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "flows_organization_id_name_version_deleted_at_key" ON "workflow"."flows"("organization_id", "name", "version", "deleted_at");

-- CreateIndex
CREATE INDEX "trigger_rules_organization_id_idx" ON "workflow"."trigger_rules"("organization_id");

-- CreateIndex
CREATE INDEX "trigger_rules_enabled_idx" ON "workflow"."trigger_rules"("enabled");

-- CreateIndex
CREATE INDEX "trigger_rule_matchers_trigger_rule_id_idx" ON "workflow"."trigger_rule_matchers"("trigger_rule_id");

-- AddForeignKey
ALTER TABLE "permissions"."api_key_permissions" ADD CONSTRAINT "api_key_permissions_organization_id_api_key_id_fkey" FOREIGN KEY ("organization_id", "api_key_id") REFERENCES "identity"."api_keys"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."api_key_permissions" ADD CONSTRAINT "api_key_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."api_key_roles" ADD CONSTRAINT "api_key_roles_organization_id_api_key_id_fkey" FOREIGN KEY ("organization_id", "api_key_id") REFERENCES "identity"."api_keys"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."api_key_roles" ADD CONSTRAINT "api_key_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "permissions"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "permissions"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"."permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."user_identities" ADD CONSTRAINT "user_identities_identity_provider_id_fkey" FOREIGN KEY ("identity_provider_id") REFERENCES "identity"."identity_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."user_identities" ADD CONSTRAINT "user_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_permissions" ADD CONSTRAINT "user_organization_permissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_permissions" ADD CONSTRAINT "user_organization_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"."permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_roles" ADD CONSTRAINT "user_organization_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "permissions"."roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_roles" ADD CONSTRAINT "user_organization_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."projects" ADD CONSTRAINT "projects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."project_users" ADD CONSTRAINT "project_users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization"."project_users" ADD CONSTRAINT "project_users_organization_id_project_ids_fkey" FOREIGN KEY ("organization_id", "project_ids") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_organization_id_project_id_fkey" FOREIGN KEY ("organization_id", "project_id") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_last_updated_by_fkey" FOREIGN KEY ("last_updated_by") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_organization_id_flowExecutionId_fkey" FOREIGN KEY ("organization_id", "flowExecutionId") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_organization_id_stepExecutionId_fkey" FOREIGN KEY ("organization_id", "stepExecutionId") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_fieldVersionId_fkey" FOREIGN KEY ("fieldVersionId") REFERENCES "workflow"."field_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "workflow"."document_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_tags" ADD CONSTRAINT "item_tags_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_tags" ADD CONSTRAINT "item_tags_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "item"."items"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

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
ALTER TABLE "workflow"."document_version" ADD CONSTRAINT "document_version_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "workflow"."documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."document_version" ADD CONSTRAINT "document_version_current_fkey" FOREIGN KEY ("documentOrganizationId", "document_id") REFERENCES "workflow"."documents"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."project_counters" ADD CONSTRAINT "project_counters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."project_counters" ADD CONSTRAINT "project_counters_organization_id_project_id_fkey" FOREIGN KEY ("organization_id", "project_id") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."configurations" ADD CONSTRAINT "configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."configurations" ADD CONSTRAINT "configurations_organization_id_project_id_fkey" FOREIGN KEY ("organization_id", "project_id") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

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
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "organization"."workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_itemOrganizationId_itemId_fkey" FOREIGN KEY ("itemOrganizationId", "itemId") REFERENCES "item"."items"("organization_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "item"."items"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_flow_execution_id_fkey" FOREIGN KEY ("organization_id", "flow_execution_id") REFERENCES "workflow"."flow_executions"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_organization_id_step_execution_id_fkey" FOREIGN KEY ("organization_id", "step_execution_id") REFERENCES "workflow"."step_executions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."documents" ADD CONSTRAINT "documents_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "organization"."workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "workflow"."trigger_rule_matchers" ADD CONSTRAINT "trigger_rule_matchers_trigger_rule_id_fkey" FOREIGN KEY ("trigger_rule_id") REFERENCES "workflow"."trigger_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
