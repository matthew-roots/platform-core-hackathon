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
