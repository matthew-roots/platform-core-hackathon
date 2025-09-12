-- CreateTable
CREATE TABLE "workflow"."schedules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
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

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("tenant_id","id")
);

-- CreateIndex
CREATE INDEX "schedules_flow_id_idx" ON "workflow"."schedules"("flow_id");

-- CreateIndex
CREATE INDEX "schedules_is_active_idx" ON "workflow"."schedules"("is_active");

-- CreateIndex
CREATE INDEX "schedules_temporal_name_idx" ON "workflow"."schedules"("temporal_name");

-- CreateIndex
CREATE INDEX "schedules_deleted_at_idx" ON "workflow"."schedules"("deleted_at");
