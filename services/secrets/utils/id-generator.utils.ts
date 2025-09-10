import { v7 as uuidv7 } from "uuid";

/**
 * ID generation utilities using UUID v7
 *
 * UUID v7 provides:
 * - Lexicographically sortable by creation time
 * - Better database indexing performance
 * - Monotonic ordering within the same millisecond
 */
export class IdGenerator {
  /**
   * Validate if a string is a valid UUID v7 format
   * UUID v7 format: xxxxxxxx-xxxx-7xxx-xxxx-xxxxxxxxxxxx
   */
  static isValidUUIDv7(uuid: string): boolean {
    const uuidv7Regex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidv7Regex.test(uuid);
  }
  /**
   * Generate a new UUID v7 for environment IDs
   */
  static generateEnvironmentId(): string {
    return uuidv7();
  }

  /**
   * Generate a new UUID v7 for work item IDs
   */
  static generateWorkItemId(): string {
    return uuidv7();
  }

  /**
   * Generate a new UUID v7 for organization IDs
   */
  static generateOrganizationId(): string {
    return uuidv7();
  }

  /**
   * Generate a new UUID v7 for any generic entity
   */
  static generateId(): string {
    return uuidv7();
  }
}
