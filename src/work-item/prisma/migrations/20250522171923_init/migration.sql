-- CreateTable
CREATE TABLE "item" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "tenant_id" UUID NOT NULL,
    "display_id" BIGINT,
    "project_id" UUID NOT NULL,
    "automation_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_id" TEXT,
    "data" JSON,
    "assigned_to" UUID,
    "assigned_by" UUID,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "locked_by" UUID,
    "priority" INTEGER NOT NULL,
    "last_updated_by" UUID,
    "status_id" INTEGER NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "item_pkey" PRIMARY KEY ("tenant_id","id")
);

-- CreateTable
CREATE TABLE "Status" (
    "id" SERIAL NOT NULL,
    "status_name" TEXT NOT NULL,

    CONSTRAINT "Status_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "tenant_id" UUID NOT NULL,
    "value" TEXT NOT NULL,
    "item_id" UUID NOT NULL,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "document_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "tenant_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("tenant_id","id")
);

-- AddForeignKey
ALTER TABLE "item" ADD CONSTRAINT "item_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "Status"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags" ADD CONSTRAINT "tags_tenant_id_item_id_fkey" FOREIGN KEY ("tenant_id", "item_id") REFERENCES "item"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_tenant_id_item_id_fkey" FOREIGN KEY ("tenant_id", "item_id") REFERENCES "item"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
