-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "item";

-- CreateTable
CREATE TABLE "item"."items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "display_id" INTEGER NOT NULL,
    "project_id" UUID NOT NULL,
    "assigned_to" UUID NOT NULL,
    "assigned_by" UUID NOT NULL,
    "last_updated_by" UUID NOT NULL,
    "status_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "items_pkey" PRIMARY KEY ("tenant_id","id")
);

-- CreateTable
CREATE TABLE "item"."item_statuses" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "item_statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item"."item_tags" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "value" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "item_tags_pkey" PRIMARY KEY ("tenant_id","id")
);

-- CreateTable
CREATE TABLE "item"."project_counters" (
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "project_counters_pkey" PRIMARY KEY ("tenant_id","project_id")
);

-- CreateIndex
CREATE INDEX "items_tenant_id_project_id_idx" ON "item"."items"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "items_tenant_id_status_id_idx" ON "item"."items"("tenant_id", "status_id");

-- CreateIndex
CREATE INDEX "items_tenant_id_assigned_to_idx" ON "item"."items"("tenant_id", "assigned_to");

-- CreateIndex
CREATE INDEX "items_deleted_at_idx" ON "item"."items"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "items_tenant_id_project_id_display_id_key" ON "item"."items"("tenant_id", "project_id", "display_id");

-- CreateIndex
CREATE UNIQUE INDEX "item_statuses_name_key" ON "item"."item_statuses"("name");

-- CreateIndex
CREATE INDEX "item_tags_tenant_id_item_id_idx" ON "item"."item_tags"("tenant_id", "item_id");

-- CreateIndex
CREATE INDEX "item_tags_value_idx" ON "item"."item_tags"("value");

-- AddForeignKey
ALTER TABLE "item"."items" ADD CONSTRAINT "items_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "item"."item_statuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item"."item_tags" ADD CONSTRAINT "item_tags_tenant_id_item_id_fkey" FOREIGN KEY ("tenant_id", "item_id") REFERENCES "item"."items"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
