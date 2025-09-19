import { PrismaClient } from "./client/client";
import log from "encore.dev/log";
import {
  createSeedConfig,
  getCurrentEnvironment,
  IdentityProviderSeeder,
  PermissionSeeder,
  RoleSeeder,
  UserSeeder,
  OrganizationSeeder,
  ProjectSeeder,
  ApiKeySeeder,
  UserOrganizationSeeder,
  CosmosSeeder,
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

      // 4. Organizations (needed for organization-specific data)
      const organizationSeeder = new OrganizationSeeder(this.prisma, config);
      const { test: organizations } = await organizationSeeder.run();

      // 5. Roles (needs permissions and organizations)
      const roleSeeder = new RoleSeeder(this.prisma, config);
      roleSeeder.setPermissions(permissions);
      roleSeeder.setOrganizations(organizations);
      const { base: baseRoles, test: testRoles } = await roleSeeder.run();
      const allRoles = [...baseRoles, ...testRoles];

      // 6. Projects (needs organizations)
      const projectSeeder = new ProjectSeeder(this.prisma, config);
      projectSeeder.setOrganizations(organizations);
      projectSeeder.setUsers(allUsers);
      const { test: projects } = await projectSeeder.run();

      // 7. API Keys (needs organizations, projects, and permissions)
      const apiKeySeeder = new ApiKeySeeder(this.prisma, config);
      apiKeySeeder.setOrganizations(organizations);
      apiKeySeeder.setProjects(projects);
      apiKeySeeder.setPermissions(permissions);
      const { test: apiKeys } = await apiKeySeeder.run();

      // 8. User-Organization relationships (needs users, organizations, permissions, and roles)
      const userOrganizationSeeder = new UserOrganizationSeeder(
        this.prisma,
        config,
      );
      userOrganizationSeeder.setUsers(allUsers);
      userOrganizationSeeder.setOrganizations(organizations);
      userOrganizationSeeder.setPermissions(permissions);
      userOrganizationSeeder.setRoles(allRoles);
      const { test: userOrganizationRelations } =
        await userOrganizationSeeder.run();

      // 9. Cosmos DB work items (needs all PostgreSQL data to be seeded first)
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
          organizations: organizations.length,
          roles: allRoles.length,
          projects: projects.length,
          apiKeys: apiKeys.length,
          userOrganizationRelations: userOrganizationRelations.length,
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
      await this.prisma.userOrganizationRole.deleteMany({});
      await this.prisma.userOrganizationPermission.deleteMany({});
      await this.prisma.projectUser.deleteMany({});
      await this.prisma.apiKey.deleteMany({});
      await this.prisma.project.deleteMany({});
      await this.prisma.rolePermissions.deleteMany({});
      await this.prisma.role.deleteMany({});
      await this.prisma.organization.deleteMany({});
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
