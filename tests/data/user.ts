import { userService } from "@roots-ai/platform-services/user/user.service";
import { faker } from "@faker-js/faker";

export async function createTestUser(
  overrides: { firstName?: string; lastName?: string; email?: string } = {},
) {
  const userData = {
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
    email: faker.internet.email(),
    ...overrides,
  };

  return userService.create(userData);
}

export async function deleteTestUser(userId: string) {
  return userService.delete(userId);
}

export async function cleanupTestUser(userId: string) {
  // Since user service uses soft delete, we'll use the same pattern as other test files
  // for cleanup by calling the service delete method
  return userService.delete(userId);
}
