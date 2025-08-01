import { tenantService } from "@roots-ai/platform-services/tenant/backend/services/tenant.service";
import { faker } from "@faker-js/faker";

export async function createTestTenant(overrides?: { name?: string }) {
  const data = {
    name: faker.company.name(),
    ...overrides,
  };

  return tenantService.create(data);
}

export async function deleteTestTenant(tenantId: string) {
  return tenantService.delete(tenantId);
}
