import { projectService } from "@roots-ai/platform-services/tenant/backend/services/project.service";
import { faker } from "@faker-js/faker";

export async function createTestProject(
  tenantId: string,
  overrides?: { name?: string },
) {
  const data = {
    name: faker.company.name(),
    ...overrides,
  };

  return projectService.create(tenantId, data);
}

export async function deleteTestProject(tenantId: string, projectId: string) {
  return projectService.delete(tenantId, projectId);
}
