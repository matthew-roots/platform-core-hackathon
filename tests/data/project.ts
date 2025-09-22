import { projectService } from "@roots-ai/platform-services/project/project.service";
import { faker } from "@faker-js/faker";

export async function createTestProject(
  organizationId: string,
  overrides?: { name?: string },
) {
  const data = {
    name: faker.company.name(),
    ...overrides,
  };

  return projectService.create(organizationId, data);
}

export async function deleteTestProject(
  organizationId: string,
  projectId: string,
) {
  return projectService.delete(organizationId, projectId);
}
