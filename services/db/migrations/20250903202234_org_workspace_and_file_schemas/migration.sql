-- CreateEnum
CREATE TYPE "tenant"."FileStatus" AS ENUM ('UPLOADING', 'UPLOADED', 'PROCESSING', 'PROCESSED', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "tenant"."FileCategory" AS ENUM ('KNOWLEDGE', 'CONTEXT', 'HELPER', 'DOCUMENT_PROCESSING');

-- CreateTable
CREATE TABLE "tenant"."orgs" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orgs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."workspaces" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant"."files" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "workflow_run_id" UUID,
    "filename" VARCHAR(500) NOT NULL,
    "original_filename" VARCHAR(500) NOT NULL,
    "file_category" "tenant"."FileCategory" NOT NULL,
    "mime_type" VARCHAR(255) NOT NULL,
    "storage_uri" TEXT NOT NULL,
    "checksum" VARCHAR(128) NOT NULL,
    "page_count" INTEGER NOT NULL DEFAULT 0,
    "file_size" BIGINT NOT NULL,
    "status" "tenant"."FileStatus" NOT NULL,
    "metadata" JSONB NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orgs_slug_key" ON "tenant"."orgs"("slug");

-- CreateIndex
CREATE INDEX "workspaces_org_id_idx" ON "tenant"."workspaces"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_org_id_name_key" ON "tenant"."workspaces"("org_id", "name");

-- CreateIndex
CREATE INDEX "files_workspace_id_idx" ON "tenant"."files"("workspace_id");

-- CreateIndex
CREATE INDEX "files_file_category_idx" ON "tenant"."files"("file_category");

-- CreateIndex
CREATE INDEX "files_status_idx" ON "tenant"."files"("status");

-- CreateIndex
CREATE INDEX "files_uploaded_at_idx" ON "tenant"."files"("uploaded_at");

-- AddForeignKey
ALTER TABLE "tenant"."workspaces" ADD CONSTRAINT "workspaces_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "tenant"."orgs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."files" ADD CONSTRAINT "files_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "tenant"."workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
