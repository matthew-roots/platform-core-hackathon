import { faker } from "@faker-js/faker";

// Set a seed for reproducibility
faker.seed(88);

/**
 * Common prefix for all test UUIDs to enable easy cleanup
 * Using '00000000' which is 8 characters and follows UUID hex format
 */
export const TEST_UUID_PREFIX = "00000000";

/**
 * Generate a UUID with the test prefix for consistent test data identification
 * Format: 00000000-xxxx-4xxx-yxxx-xxxxxxxxxxxx (standard UUID v4 format)
 *
 * @returns A UUID string that starts with the test prefix
 */
export function generateTestUUID(): string {
  const uuid = faker.string.uuid();
  // Replace the first 8 characters with our test prefix
  return `${TEST_UUID_PREFIX}-${uuid.substring(9)}`;
}

/**
 * Generate multiple test UUIDs
 *
 * @param count Number of UUIDs to generate
 * @returns Array of UUID strings with test prefix
 */
export function generateTestUUIDs(count: number): string[] {
  return Array.from({ length: count }, () => generateTestUUID());
}

/**
 * Check if a UUID is a test UUID (starts with test prefix)
 *
 * @param uuid UUID string to check
 * @returns True if the UUID starts with the test prefix
 */
export function isTestUUID(uuid: string): boolean {
  return uuid.startsWith(TEST_UUID_PREFIX);
}

/**
 * Get a default system user ID for tests
 * This uses the test prefix but with specific deterministic suffix for consistency
 */
export function getTestSystemUserId(): string {
  return `${TEST_UUID_PREFIX}-0000-4000-8000-000000000000`;
}

/**
 * Generate a specific test UUID for a given identifier
 * Useful for creating predictable UUIDs in tests
 *
 * @param identifier A string identifier to make the UUID predictable
 * @returns A deterministic UUID with test prefix
 */
export function generateTestUUIDForIdentifier(identifier: string): string {
  // Create a simple hash from the identifier
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    const char = identifier.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }

  // Convert hash to hex and pad/truncate to fit UUID format
  const hashHex = Math.abs(hash).toString(16).padStart(8, "0").substring(0, 8);
  const baseUuid = faker.string.uuid();
  // Extract the last two segments (4th and 5th) from faker UUID
  const fourthSegment = baseUuid.substring(19, 23); // 4 characters
  const fifthSegment = baseUuid.substring(24); // 12 characters

  return `${TEST_UUID_PREFIX}-${hashHex.substring(0, 4)}-4${hashHex.substring(
    4,
    7,
  )}-8${fourthSegment.substring(1)}-${fifthSegment}`;
}

/**
 * Generate a test ID for a specific entity type and number
 * Useful for creating predictable test IDs
 *
 * @param prefix Entity type prefix (e.g., "item", "tag", "doc")
 * @param number Sequential number for the entity
 * @returns A deterministic UUID with test prefix
 */
export function generateTestId(prefix: string, number: number): string {
  return generateTestUUIDForIdentifier(`${prefix}-${number}`);
}

/**
 * Predefined test UUIDs for common test scenarios
 */
export const TEST_UUIDS = {
  SYSTEM_USER: getTestSystemUserId(),
  DEFAULT_TENANT: generateTestUUIDForIdentifier("default-tenant"),
  DEFAULT_PROJECT: generateTestUUIDForIdentifier("default-project"),
  DEFAULT_API_KEY: generateTestUUIDForIdentifier("default-api-key"),
  DEFAULT_PERMISSION: generateTestUUIDForIdentifier("default-permission"),
  DEFAULT_ROLE: generateTestUUIDForIdentifier("default-role"),
  DEFAULT_IDENTITY_PROVIDER: generateTestUUIDForIdentifier(
    "default-identity-provider",
  ),
  USER_1: generateTestUUIDForIdentifier("user-1"),
  USER_2: generateTestUUIDForIdentifier("user-2"),
  TENANT_1: generateTestUUIDForIdentifier("tenant-1"),
  TENANT_2: generateTestUUIDForIdentifier("tenant-2"),
  PROJECT_1: generateTestUUIDForIdentifier("project-1"),
  PROJECT_2: generateTestUUIDForIdentifier("project-2"),
  ORG_1: generateTestUUIDForIdentifier("org-1"),
  ORG_2: generateTestUUIDForIdentifier("org-2"),
  generateTestId,
} as const;
