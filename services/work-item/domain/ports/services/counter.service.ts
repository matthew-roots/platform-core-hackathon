/**
 * Domain interface for counter service
 * This defines the contract for atomic counter operations without infrastructure concerns
 */
export interface CounterService {
  /**
   * Atomically allocates the next display ID for a project
   * @param projectId The project to allocate an ID for
   * @param tenantId The tenant ID for multi-tenancy
   * @returns The newly allocated display ID
   * @throws {RepositoryError} if the operation fails
   */
  allocateDisplayId(projectId: string, tenantId: string): Promise<number>;
}
