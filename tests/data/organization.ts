import { organizationService } from "@roots-ai/platform-services/organization/organization.service";
import { faker } from "@faker-js/faker";

export async function createTestOrganization(overrides?: { name?: string }) {
  const data = {
    name: faker.company.name(),
    ...overrides,
  };

  return organizationService.create(data);
}

export async function deleteTestOrganization(organizationId: string) {
  return organizationService.delete(organizationId);
}
