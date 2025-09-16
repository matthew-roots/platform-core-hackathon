-- CreateTable
CREATE TABLE "tenant"."configurations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" VARCHAR(1000),
    "value" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "configurations_pkey" PRIMARY KEY ("tenant_id","id")
);

-- CreateIndex
CREATE INDEX "configurations_tenant_id_project_id_idx" ON "tenant"."configurations"("tenant_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "configurations_name_unique" ON "tenant"."configurations"("tenant_id", "project_id", "name", "deleted_at");

-- AddForeignKey
ALTER TABLE "tenant"."configurations" ADD CONSTRAINT "configurations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant"."configurations" ADD CONSTRAINT "configurations_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "tenant"."projects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
