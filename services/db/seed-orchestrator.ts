import { PrismaClient } from "./client/client";
import log from "encore.dev/log";
import {
  createSeedConfig,
  getCurrentEnvironment,
  IdentityProviderSeeder,
  PermissionSeeder,
  RoleSeeder,
  UserSeeder,
  TenantSeeder,
  ProjectSeeder,
  FlowSeeder,
  ApiKeySeeder,
  UserTenantSeeder,
  CosmosSeeder,
  PersistenceSeeder,
} from "./seeders";

export class SeedOrchestrator {
  private prisma: PrismaClient;
  private logger = log.with({ component: "seed-orchestrator" });

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Run all seeders in the correct order
   */
  async seed(environment?: string): Promise<void> {
    const config = createSeedConfig(environment as any);
    const currentEnv = getCurrentEnvironment();

    this.logger.info("Starting database seeding", {
      environment: currentEnv,
      targetEnvironment: config.environment,
      generateTestData: config.generateTestData,
      dataAmounts: config.dataAmounts,
    });

    try {
      // 1. Identity Providers (needed for user identities)
      const identityProviderSeeder = new IdentityProviderSeeder(
        this.prisma,
        config,
      );
      const { base: baseProviders, test: testProviders } =
        await identityProviderSeeder.run();
      const allProviders = [...baseProviders, ...testProviders];

      // 2. Permissions (needed for roles and user permissions)
      const permissionSeeder = new PermissionSeeder(this.prisma, config);
      const { base: permissions } = await permissionSeeder.run();

      // 3. Users (needed for created/updated by fields and relationships)
      const userSeeder = new UserSeeder(this.prisma, config);
      userSeeder.setIdentityProviders(allProviders);
      await userSeeder.run();
      const allUsers = userSeeder.getUsers(); // Get all users including base ones

      // 4. Tenants (needed for tenant-specific data)
      const tenantSeeder = new TenantSeeder(this.prisma, config);
      const { test: tenants } = await tenantSeeder.run();

      // 5. Roles (needs permissions and tenants)
      const roleSeeder = new RoleSeeder(this.prisma, config);
      roleSeeder.setPermissions(permissions);
      roleSeeder.setTenants(tenants);
      const { base: baseRoles, test: testRoles } = await roleSeeder.run();
      const allRoles = [...baseRoles, ...testRoles];

      // 6. Projects (needs tenants)
      const projectSeeder = new ProjectSeeder(this.prisma, config);
      projectSeeder.setTenants(tenants);
      projectSeeder.setUsers(allUsers);
      const { test: projects } = await projectSeeder.run();

      // 7. Flows (needs tenants and projects)
      const flowSeeder = new FlowSeeder(this.prisma, config);
      flowSeeder.setTenants(tenants);
      flowSeeder.setProjects(projects);
      const { base: flows, test: testFlows } = await flowSeeder.run();
      const allFlows = [...flows, ...testFlows];

      // 8. API Keys (needs tenants, projects, and permissions)
      const apiKeySeeder = new ApiKeySeeder(this.prisma, config);
      apiKeySeeder.setTenants(tenants);
      apiKeySeeder.setProjects(projects);
      apiKeySeeder.setPermissions(permissions);
      const { test: apiKeys } = await apiKeySeeder.run();

      // 9. User-Tenant relationships (needs users, tenants, permissions, and roles)
      const userTenantSeeder = new UserTenantSeeder(this.prisma, config);
      userTenantSeeder.setUsers(allUsers);
      userTenantSeeder.setTenants(tenants);
      userTenantSeeder.setPermissions(permissions);
      userTenantSeeder.setRoles(allRoles);
      const { test: userTenantRelations } = await userTenantSeeder.run();

      // 10. Persistence layer data (needs tenants and flow execution structures)
      let persistenceData: any[] = [];
      try {
        const persistenceSeeder = new PersistenceSeeder(this.prisma, config);
        persistenceSeeder.setTenants(tenants);
        const { test: persistence } = await persistenceSeeder.run();
        persistenceData = persistence || [];
      } catch (error) {
        this.logger.warn(
          "Persistence layer seeding failed, continuing without persistence data",
          {
            error: error instanceof Error ? error.message : error,
          },
        );
      }

      // 11. Cosmos DB work items (needs all PostgreSQL data to be seeded first)
      let cosmosWorkItems: any[] = [];
      try {
        const cosmosSeeder = new CosmosSeeder(this.prisma, config);
        const { test: workItems } = await cosmosSeeder.run();
        cosmosWorkItems = workItems || [];
      } catch (error) {
        this.logger.warn(
          "Cosmos DB seeding failed, continuing with PostgreSQL only",
          {
            error: error instanceof Error ? error.message : error,
          },
        );
      }

      // Summary
      this.logger.info("Database seeding completed successfully", {
        environment: config.environment,
        summary: {
          identityProviders: allProviders.length,
          permissions: permissions.length,
          users: allUsers.length,
          tenants: tenants.length,
          roles: allRoles.length,
          projects: projects.length,
          flows: allFlows.length,
          apiKeys: apiKeys.length,
          userTenantRelations: userTenantRelations.length,
          persistenceData: persistenceData.length,
          cosmosWorkItems: cosmosWorkItems.length,
        },
      });
    } catch (error) {
      this.logger.error("Database seeding failed", { error });
      throw error;
    }
  }

  /**
   * Clear all seeded data (useful for tests)
   */
  async clear(): Promise<void> {
    this.logger.info("Clearing all seeded data");

    try {
      // Delete in reverse dependency order
      // First, clear persistence layer data
      await this.prisma.checkpoint.deleteMany({});
      await this.prisma.field.deleteMany({});
      await this.prisma.artifact.deleteMany({});
      await this.prisma.document.deleteMany({});
      await this.prisma.item.deleteMany({});
      await this.prisma.stepExecution.deleteMany({});
      await this.prisma.flowExecution.deleteMany({});
      await this.prisma.flow.deleteMany({});
      
      // Then clear existing data
      await this.prisma.userTenantRole.deleteMany({});
      await this.prisma.userTenantPermission.deleteMany({});
      await this.prisma.projectUser.deleteMany({});
      await this.prisma.apiKey.deleteMany({});
      await this.prisma.project.deleteMany({});
      await this.prisma.rolePermissions.deleteMany({});
      await this.prisma.role.deleteMany({});
      await this.prisma.tenant.deleteMany({});
      await this.prisma.userIdentity.deleteMany({});
      await this.prisma.user.deleteMany({});
      await this.prisma.permission.deleteMany({});
      await this.prisma.identityProvider.deleteMany({});

      this.logger.info("All seeded data cleared successfully");
    } catch (error) {
      this.logger.error("Failed to clear seeded data", { error });
      throw error;
    }
  }

  /**
   * Reset and reseed database
   */
  async reset(environment?: string): Promise<void> {
    await this.clear();
    await this.seed(environment);
  }
}
