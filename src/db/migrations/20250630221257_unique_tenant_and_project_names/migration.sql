-- CreateIndex
CREATE UNIQUE INDEX "projects_name_unique" ON "tenant"."projects"("tenant_id", "name") WHERE "deleted_at" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "tenants_name_unique" ON "tenant"."tenants"("name") WHERE "deleted_at" IS NULL;
