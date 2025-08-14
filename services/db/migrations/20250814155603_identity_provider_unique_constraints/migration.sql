/*
  Warnings:

  - A unique constraint covering the columns `[domain_hint,deleted_at]` on the table `identity_providers` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[hostnames,deleted_at]` on the table `identity_providers` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "identity_providers_domain_hint_unique" ON "identity"."identity_providers"("domain_hint", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "identity_providers_hostnames_unique" ON "identity"."identity_providers"("hostnames", "deleted_at");
