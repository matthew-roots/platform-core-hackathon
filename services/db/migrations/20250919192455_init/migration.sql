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
CREATE TYPE "identity"."UserStatus" AS ENUM ('INVITED', 'ACTIVE', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "item"."ItemStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'DEFERRED', 'REVIEW', 'COMPLETE', 'CLOSED', 'FAILED');

-- CreateEnum
CREATE TYPE "workflow"."FileStatus" AS ENUM ('UPLOADING', 'UPLOADED', 'PROCESSING', 'PROCESSED', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "workflow"."FileCategory" AS ENUM ('KNOWLEDGE', 'CONTEXT', 'HELPER', 'DOCUMENT_PROCESSING');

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

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow"."flows" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(255),
    "configuration" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flows_pkey" PRIMARY KEY ("id")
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
CREATE INDEX "schedules_flow_id_idx" ON "workflow"."schedules"("flow_id");

-- CreateIndex
CREATE INDEX "schedules_is_active_idx" ON "workflow"."schedules"("is_active");

-- CreateIndex
CREATE INDEX "schedules_temporal_name_idx" ON "workflow"."schedules"("temporal_name");

-- CreateIndex
CREATE INDEX "schedules_deleted_at_idx" ON "workflow"."schedules"("deleted_at");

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
ALTER TABLE "identity"."user_identities" ADD CONSTRAINT "user_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."user_identities" ADD CONSTRAINT "user_identities_identity_provider_id_fkey" FOREIGN KEY ("identity_provider_id") REFERENCES "identity"."identity_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_permissions" ADD CONSTRAINT "user_organization_permissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_permissions" ADD CONSTRAINT "user_organization_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"."permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_roles" ADD CONSTRAINT "user_organization_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permissions"."user_organization_roles" ADD CONSTRAINT "user_organization_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "permissions"."roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "item"."item_tags" ADD CONSTRAINT "item_tags_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_tags" ADD CONSTRAINT "item_tags_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "item"."items"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."project_counters" ADD CONSTRAINT "project_counters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."project_counters" ADD CONSTRAINT "project_counters_organization_id_project_id_fkey" FOREIGN KEY ("organization_id", "project_id") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."configurations" ADD CONSTRAINT "configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."configurations" ADD CONSTRAINT "configurations_organization_id_project_id_fkey" FOREIGN KEY ("organization_id", "project_id") REFERENCES "organization"."projects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"."organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "organization"."workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow"."files" ADD CONSTRAINT "files_itemOrganizationId_itemId_fkey" FOREIGN KEY ("itemOrganizationId", "itemId") REFERENCES "item"."items"("organization_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;
