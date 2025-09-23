-- CreateEnum
CREATE TYPE "workflow"."EventSource" AS ENUM ('GRAPH_MESSAGE', 'STORAGE_SFTP', 'HTTP_DIRECT');

-- CreateEnum
CREATE TYPE "workflow"."MatchOperator" AS ENUM ('EQUALS', 'CONTAINS', 'REGEX', 'STARTS_WITH', 'ENDS_WITH');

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
CREATE INDEX "trigger_rules_organization_id_idx" ON "workflow"."trigger_rules"("organization_id");

-- CreateIndex
CREATE INDEX "trigger_rules_enabled_idx" ON "workflow"."trigger_rules"("enabled");

-- CreateIndex
CREATE INDEX "trigger_rule_matchers_trigger_rule_id_idx" ON "workflow"."trigger_rule_matchers"("trigger_rule_id");

-- AddForeignKey
ALTER TABLE "workflow"."trigger_rule_matchers" ADD CONSTRAINT "trigger_rule_matchers_trigger_rule_id_fkey" FOREIGN KEY ("trigger_rule_id") REFERENCES "workflow"."trigger_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
