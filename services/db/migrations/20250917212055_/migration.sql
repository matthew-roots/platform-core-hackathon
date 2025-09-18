/*
  Warnings:

  - A unique constraint covering the columns `[tenant_id,name,deleted_at]` on the table `flows` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `tenant_id` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Added the required column `description` to the `flows` table without a default value. This is not possible if the table is not empty.
  - Changed the type of `created_by` on the `flows` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "meta_agent";

-- AlterTable
ALTER TABLE "workflow"."flows" ADD COLUMN     "current_version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "deleted_at" TIMESTAMPTZ(6),
ADD COLUMN     "deleted_by" UUID,
ADD COLUMN     "project_id" UUID,
ADD COLUMN     "tenant_id" UUID NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMPTZ(6),
ADD COLUMN     "updated_by" UUID,
DROP COLUMN "description",
ADD COLUMN     "description" JSONB NOT NULL,
DROP COLUMN "created_by",
ADD COLUMN     "created_by" UUID NOT NULL;

-- CreateTable
CREATE TABLE "workflow"."flow_patches" (
    "id" UUID NOT NULL,
    "flow_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "patch" JSONB NOT NULL,
    "hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "flow_patches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."flow_locks" (
    "id" UUID NOT NULL,
    "flow_id" UUID NOT NULL,
    "locked_by" UUID NOT NULL,
    "locked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "flow_locks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."flow_memberships" (
    "id" UUID NOT NULL,
    "flow_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,

    CONSTRAINT "flow_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."runs" (
    "id" UUID NOT NULL,
    "flow_id" UUID NOT NULL,
    "flow_version" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),
    "success" BOOLEAN,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,

    CONSTRAINT "runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."run_states" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "encryption_config_id" UUID,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "name" VARCHAR(255) NOT NULL,
    "description" JSONB NOT NULL,
    "is_initial" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "run_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."run_state_patches" (
    "id" UUID NOT NULL,
    "run_state_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "patch" JSONB NOT NULL,
    "hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "run_state_patches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."run_state_memberships" (
    "id" UUID NOT NULL,
    "run_state_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "run_state_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."run_traces" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "run_state_start_id" UUID,
    "run_state_end_id" UUID,
    "run_state_start_version" INTEGER,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),
    "success" BOOLEAN,
    "action_id" UUID,
    "sequence_number" INTEGER NOT NULL,
    "run_state_end_version" INTEGER,

    CONSTRAINT "run_traces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."secrets" (
    "id" UUID NOT NULL,
    "encryption_config_id" UUID NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "secrets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."encryption_configs" (
    "id" UUID NOT NULL,
    "key_vault" VARCHAR(255) NOT NULL,
    "key_name" VARCHAR(255) NOT NULL,
    "key_version" VARCHAR(255) NOT NULL,
    "encrypted_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encryption_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."run_state_secrets" (
    "run_state_id" UUID NOT NULL,
    "secret_id" UUID NOT NULL,

    CONSTRAINT "run_state_secrets_pkey" PRIMARY KEY ("run_state_id","secret_id")
);

-- CreateTable
CREATE TABLE "meta_agent"."conversation_sessions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID,
    "user_id" UUID NOT NULL,
    "state" VARCHAR(20) NOT NULL,
    "conversation_step" VARCHAR(50) NOT NULL,
    "context" JSONB NOT NULL,
    "extracted_entities" JSONB NOT NULL,
    "workflow_spec" JSONB,
    "message_count" INTEGER NOT NULL DEFAULT 0,
    "last_activity" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,

    CONSTRAINT "conversation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_agent"."conversation_messages" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_agent"."langgraph_checkpoints" (
    "id" UUID NOT NULL,
    "thread_id" VARCHAR(255) NOT NULL,
    "checkpoint" JSONB NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "hash" VARCHAR(64) NOT NULL,
    "parent_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "langgraph_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flow_patches_flow_id_version_idx" ON "workflow"."flow_patches"("flow_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "flow_patches_flow_id_version_key" ON "workflow"."flow_patches"("flow_id", "version");

-- CreateIndex
CREATE INDEX "flow_locks_flow_id_active_idx" ON "workflow"."flow_locks"("flow_id", "active");

-- CreateIndex
CREATE INDEX "flow_memberships_tenant_id_project_id_idx" ON "workflow"."flow_memberships"("tenant_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "flow_memberships_flow_id_tenant_id_project_id_key" ON "workflow"."flow_memberships"("flow_id", "tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "runs_flow_id_started_at_idx" ON "workflow"."runs"("flow_id", "started_at");

-- CreateIndex
CREATE INDEX "runs_flow_id_success_idx" ON "workflow"."runs"("flow_id", "success");

-- CreateIndex
CREATE INDEX "run_states_run_id_idx" ON "workflow"."run_states"("run_id");

-- CreateIndex
CREATE UNIQUE INDEX "run_states_run_id_name_key" ON "workflow"."run_states"("run_id", "name");

-- CreateIndex
CREATE INDEX "run_state_patches_run_state_id_version_idx" ON "workflow"."run_state_patches"("run_state_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "run_state_patches_run_state_id_version_key" ON "workflow"."run_state_patches"("run_state_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "run_state_memberships_run_state_id_tenant_id_project_id_key" ON "workflow"."run_state_memberships"("run_state_id", "tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "run_traces_run_id_sequence_number_idx" ON "workflow"."run_traces"("run_id", "sequence_number");

-- CreateIndex
CREATE INDEX "run_traces_run_id_started_at_idx" ON "workflow"."run_traces"("run_id", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "encryption_configs_key_vault_key_name_key_version_key" ON "workflow"."encryption_configs"("key_vault", "key_name", "key_version");

-- CreateIndex
CREATE INDEX "conversation_sessions_tenant_id_idx" ON "meta_agent"."conversation_sessions"("tenant_id");

-- CreateIndex
CREATE INDEX "conversation_sessions_user_id_idx" ON "meta_agent"."conversation_sessions"("user_id");

-- CreateIndex
CREATE INDEX "conversation_sessions_tenant_id_user_id_idx" ON "meta_agent"."conversation_sessions"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "conversation_sessions_state_idx" ON "meta_agent"."conversation_sessions"("state");

-- CreateIndex
CREATE INDEX "conversation_messages_session_id_idx" ON "meta_agent"."conversation_messages"("session_id");

-- CreateIndex
CREATE INDEX "conversation_messages_timestamp_idx" ON "meta_agent"."conversation_messages"("timestamp");

-- CreateIndex
CREATE INDEX "langgraph_checkpoints_thread_id_version_idx" ON "meta_agent"."langgraph_checkpoints"("thread_id", "version" DESC);

-- CreateIndex
CREATE INDEX "langgraph_checkpoints_thread_id_created_at_idx" ON "meta_agent"."langgraph_checkpoints"("thread_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "langgraph_checkpoints_parent_id_idx" ON "meta_agent"."langgraph_checkpoints"("parent_id");

-- CreateIndex
CREATE INDEX "flows_tenant_id_project_id_idx" ON "workflow"."flows"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "flows_tenant_id_idx" ON "workflow"."flows"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "flows_tenant_id_name_deleted_at_key" ON "workflow"."flows"("tenant_id", "name", "deleted_at");

-- AddForeignKey
ALTER TABLE "workflow"."flow_patches" ADD CONSTRAINT "flow_patches_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "workflow"."flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flow_locks" ADD CONSTRAINT "flow_locks_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "workflow"."flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."flow_memberships" ADD CONSTRAINT "flow_memberships_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "workflow"."flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."runs" ADD CONSTRAINT "runs_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "workflow"."flows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."run_states" ADD CONSTRAINT "run_states_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "workflow"."runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."run_state_patches" ADD CONSTRAINT "run_state_patches_run_state_id_fkey" FOREIGN KEY ("run_state_id") REFERENCES "workflow"."run_states"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."run_state_memberships" ADD CONSTRAINT "run_state_memberships_run_state_id_fkey" FOREIGN KEY ("run_state_id") REFERENCES "workflow"."run_states"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."run_traces" ADD CONSTRAINT "run_traces_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "workflow"."runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."secrets" ADD CONSTRAINT "secrets_encryption_config_id_fkey" FOREIGN KEY ("encryption_config_id") REFERENCES "workflow"."encryption_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."run_state_secrets" ADD CONSTRAINT "run_state_secrets_run_state_id_fkey" FOREIGN KEY ("run_state_id") REFERENCES "workflow"."run_states"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."run_state_secrets" ADD CONSTRAINT "run_state_secrets_secret_id_fkey" FOREIGN KEY ("secret_id") REFERENCES "workflow"."secrets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_agent"."conversation_messages" ADD CONSTRAINT "conversation_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "meta_agent"."conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_agent"."langgraph_checkpoints" ADD CONSTRAINT "langgraph_checkpoints_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "meta_agent"."langgraph_checkpoints"("id") ON DELETE SET NULL ON UPDATE CASCADE;
