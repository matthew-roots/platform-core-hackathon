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
  FlowSeeder,
  ApiKeySeeder,
  UserOrganizationSeeder,
  // PersistenceSeeder,
  WorkItemSeeder,
  WorkspaceSeeder,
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
      const { base: baseOrganizations, test: organizations } = await organizationSeeder.run();
      const allOrganizations = [...baseOrganizations, ...organizations];

      // 5. Workspaces (depend on organizations)
      const workspaceSeeder = new WorkspaceSeeder(this.prisma, config);
      workspaceSeeder.setOrganizations(organizations);
      const { base: baseWorkspaces, test: testWorkspaces } = await workspaceSeeder.run();
      const allWorkspaces = [...baseWorkspaces, ...testWorkspaces];

      // 6. Roles (needs permissions and organizations)
      const roleSeeder = new RoleSeeder(this.prisma, config);
      roleSeeder.setPermissions(permissions);
      roleSeeder.setOrganizations(organizations);
      const { base: baseRoles, test: testRoles } = await roleSeeder.run();
      const allRoles = [...baseRoles, ...testRoles];

      // 7. Projects (needs organizations)
      const projectSeeder = new ProjectSeeder(this.prisma, config);
      projectSeeder.setOrganizations(organizations);
      projectSeeder.setUsers(allUsers);
      const { test: projects } = await projectSeeder.run();

      // 7. Flows (needs organizations and projects)
      const flowSeeder = new FlowSeeder(this.prisma, config);
      flowSeeder.setTenants(organizations);
      flowSeeder.setProjects(projects);
      const { base: flows, test: testFlows } = await flowSeeder.run();
      const allFlows = [...flows, ...testFlows];

      // 8. API Keys (needs organizations, projects, and permissions)
      const apiKeySeeder = new ApiKeySeeder(this.prisma, config);
      apiKeySeeder.setOrganizations(organizations);
      apiKeySeeder.setProjects(projects);
      apiKeySeeder.setPermissions(permissions);
      const { test: apiKeys } = await apiKeySeeder.run();

      // 9. User-Organization relationships (needs users, organizations, permissions, and roles)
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

      // 11. Work Items (needs all PostgreSQL data to be seeded first)
      const workItemSeeder = new WorkItemSeeder(this.prisma, config);
      workItemSeeder.setOrganizations(organizations);
      workItemSeeder.setProjects(projects);
      workItemSeeder.setUsers(allUsers);
      workItemSeeder.setWorkspaces(allWorkspaces);
      const { base: baseWorkItemData, test: testWorkItems } =
        await workItemSeeder.run();
      const workItemData = [...baseWorkItemData, ...testWorkItems];

      // Log test data for API testing
      if (organizations.length > 0 && projects.length > 0 && allUsers.length > 0 && allOrganizations.length > 0) {
        await this.logTestDataTable(organizations, projects, allUsers, apiKeys);
      }

      // Summary
      this.logger.info("Database seeding completed successfully", {
        environment: config.environment,
        summary: {
          identityProviders: allProviders.length,
          permissions: permissions.length,
          users: allUsers.length,
          organizations: organizations.length,
          workspaces: allWorkspaces.length,
          roles: allRoles.length,
          projects: projects.length,
          flows: allFlows.length,
          apiKeys: apiKeys.length,
          userOrganizationRelations: userOrganizationRelations.length,
          // persistenceData: persistenceData.length,
          workItems: workItemData.length,
        },
      });
      if (apiKeys.length > 0) {
        await this.logApiKeysTable(apiKeys, projects, apiKeySeeder);
      }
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
      // Work item related tables first
      await this.prisma.itemTag.deleteMany({});
      await this.prisma.item.deleteMany({});
      await this.prisma.projectCounter.deleteMany({});

      // Then core tables
      await this.prisma.file.deleteMany({});
      await this.prisma.workspace.deleteMany({});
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

  /**
   * Log test data table for easy API testing
   */
  private async logTestDataTable(
    organizations: any[],
    projects: any[],
    users: any[],
    apiKeys: any[]
  ): Promise<void> {
    console.log("\n╔═══════════════════════════════════════════════════════╗");
    console.log("║           TEST DATA FOR API TESTING                 ║");
    console.log("╚═══════════════════════════════════════════════════════╝");
    console.log("═".repeat(80));

    console.log(`\nSample Organization:`);
    console.log(`  ID:   ${organizations[0].id}`);
    console.log(`  Name: ${organizations[0].name}`);

    console.log(`\nSample User:`);
    console.log(`  ID:   ${users[0].id}`);
    console.log(`  Name: ${users[0].firstName} ${users[0].lastName || ''}`);

    console.log(`\nSample Project:`);
    console.log(`  ID:        ${projects[0].id}`);
    console.log(`  Name:      ${projects[0].name}`);
    console.log(`  Organization ID: ${projects[0].organizationId}`);

    console.log("\n" + "═".repeat(80));
    console.log("Copy these values for your API test script:\n");
    console.log(`ORGANIZATION_ID="${organizations[0].id}"`);
    console.log(`USER_ID="${users[0].id}"`);
    console.log(`PROJECT_ID="${projects[0].id}"`);
    console.log("# API Key will be shown in the detailed API keys table below");
    console.log("\n" + "═".repeat(80) + "\n");
  }

  /**
   * Log a formatted table of API keys with their permissions and projects
   */
  private async logApiKeysTable(
    apiKeys: any[],
    projects: any[],
    apiKeySeeder: any,
  ): Promise<void> {
    // Prepare table data
    const tableData = [];

    for (const apiKey of apiKeys) {
      // Get permissions for this API key
      const apiKeyPermissions = await this.prisma.apiKeyPermission.findMany({
        where: { apiKeyId: apiKey.id },
        include: { permission: true },
      });

      // Get project IDs
      const projectIds = apiKey.projectIds;

      // Format permissions as scope:action
      const permissionNames = apiKeyPermissions.map(
        (ap: any) => `${ap.permission.scope}:${ap.permission.action}`,
      );

      // Get the full API key from the seeder
      const fullApiKey =
        apiKeySeeder.getFullApiKey(apiKey.id) || apiKey.apiKeyPrefix;

      tableData.push({
        apiKey: fullApiKey,
        permissionCount: apiKeyPermissions.length,
        projectCount: apiKey.projectIds.length,
        projects: projectIds.join(", ") || "None",
        permissions: permissionNames.join(", ") || "None",
      });
    }

    // Print pretty table
    this.printPrettyTable(tableData);

    // Also log as structured data for better log parsing
    this.logger.info("API Keys Details", {
      apiKeysCount: apiKeys.length,
      details: tableData,
    });
  }

  /**
   * Print a pretty ASCII table to the console
   */
  private printPrettyTable(data: any[]): void {
    if (data.length === 0) return;

    // Print table header
    console.log("\n╔═══════════════════════════════════════════════════════╗");
    console.log("║           API KEYS SUMMARY TABLE                     ║");
    console.log("╚═══════════════════════════════════════════════════════╝");
    console.log("═".repeat(80));

    // Print each API key as a formatted block
    data.forEach((row, index) => {
      console.log(`\nAPI Key #${index + 1}:`);
      console.log("─".repeat(80));
      console.log(`Key:         ${row.apiKey}`);
      console.log(`Permissions: ${row.permissionCount}`);
      console.log(`Projects:    ${row.projectCount}`);

      // Print project IDs, one per line
      if (row.projects !== "None") {
        const projectIds = row.projects.split(", ");
        console.log("Project IDs:");
        projectIds.forEach((id: string) => {
          console.log(`  - ${id}`);
        });
      } else {
        console.log("Project IDs: None");
      }

      // Print permissions in a more readable format
      if (row.permissions !== "None") {
        const perms = row.permissions.split(", ");
        console.log("Permissions:");
        // Group permissions by scope for better readability
        const permsByScope: { [key: string]: string[] } = {};
        perms.forEach((perm: string) => {
          const [scope, action] = perm.split(":");
          if (!permsByScope[scope]) {
            permsByScope[scope] = [];
          }
          permsByScope[scope].push(action);
        });

        Object.entries(permsByScope).forEach(([scope, actions]) => {
          console.log(`  ${scope}:`);
          actions.forEach((action) => {
            console.log(`    - ${action}`);
          });
        });
      } else {
        console.log("Permissions: None");
      }
    });

    console.log("\n" + "═".repeat(80));
    console.log(`Total API Keys: ${data.length}\n`);
  }
}
