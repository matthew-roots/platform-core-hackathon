-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "meta_agent";

-- CreateTable
CREATE TABLE "meta_agent"."conversation_sessions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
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
CREATE INDEX "conversation_sessions_organization_id_idx" ON "meta_agent"."conversation_sessions"("organization_id");

-- CreateIndex
CREATE INDEX "conversation_sessions_user_id_idx" ON "meta_agent"."conversation_sessions"("user_id");

-- CreateIndex
CREATE INDEX "conversation_sessions_organization_id_user_id_idx" ON "meta_agent"."conversation_sessions"("organization_id", "user_id");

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

-- AddForeignKey
ALTER TABLE "meta_agent"."conversation_messages" ADD CONSTRAINT "conversation_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "meta_agent"."conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta_agent"."langgraph_checkpoints" ADD CONSTRAINT "langgraph_checkpoints_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "meta_agent"."langgraph_checkpoints"("id") ON DELETE SET NULL ON UPDATE CASCADE;
