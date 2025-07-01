-- CreateIndex
CREATE UNIQUE INDEX "projects_name_unique" ON "tenant"."projects"("tenant_id", "name", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "tenants_name_unique" ON "tenant"."tenants"("name", "deleted_at");
