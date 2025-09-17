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
  PersistenceSeeder,
  WorkItemSeeder,
  OrgSeeder,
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

      // 4. Organizations (independent entities)
      const orgSeeder = new OrgSeeder(this.prisma, config);
      const { base: baseOrgs, test: testOrgs } = await orgSeeder.run();
      const allOrgs = [...baseOrgs, ...testOrgs];

      // 5. Workspaces (depend on organizations)
      const workspaceSeeder = new WorkspaceSeeder(this.prisma, config);
      workspaceSeeder.setOrgs(allOrgs);
      const { base: baseWorkspaces, test: testWorkspaces } = await workspaceSeeder.run();
      const allWorkspaces = [...baseWorkspaces, ...testWorkspaces];

      // 6. Tenants (needed for tenant-specific data)
      const tenantSeeder = new TenantSeeder(this.prisma, config);
      const { test: tenants } = await tenantSeeder.run();

      // 7. Roles (needs permissions and tenants)
      const roleSeeder = new RoleSeeder(this.prisma, config);
      roleSeeder.setPermissions(permissions);
      roleSeeder.setTenants(tenants);
      const { base: baseRoles, test: testRoles } = await roleSeeder.run();
      const allRoles = [...baseRoles, ...testRoles];

      // 8. Projects (needs tenants)
      const projectSeeder = new ProjectSeeder(this.prisma, config);
      projectSeeder.setTenants(tenants);
      projectSeeder.setUsers(allUsers);
      const { test: projects } = await projectSeeder.run();

      // 9. API Keys (needs tenants, projects, and permissions)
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

      // 10. User-Tenant relationships (needs users, tenants, permissions, and roles)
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


      // 9. Work Items (needs all PostgreSQL data to be seeded first)
      // const workItemSeeder = new WorkItemSeeder(this.prisma, config);
      // workItemSeeder.setTenants(tenants);
      // workItemSeeder.setProjects(projects);
      // workItemSeeder.setUsers(allUsers);
      // workItemSeeder.setOrgs(allOrgs);
      // workItemSeeder.setWorkspaces(allWorkspaces);
      // const { base: baseWorkItemData, test: testWorkItems } =
      //   await workItemSeeder.run();
      // const workItemData = [...baseWorkItemData, ...testWorkItems];

      // // Log test data for API testing
      // if (tenants.length > 0 && projects.length > 0 && allUsers.length > 0 && allOrgs.length > 0) {
      //   await this.logTestDataTable(tenants, projects, allUsers, allOrgs, apiKeys);
      // }

      // Summary
      this.logger.info("Database seeding completed successfully", {
        environment: config.environment,
        summary: {
          identityProviders: allProviders.length,
          permissions: permissions.length,
          users: allUsers.length,
          orgs: allOrgs.length,
          workspaces: allWorkspaces.length,
          tenants: tenants.length,
          roles: allRoles.length,
          projects: projects.length,
          flows: allFlows.length,
          apiKeys: apiKeys.length,
          userTenantRelations: userTenantRelations.length,
          persistenceData: persistenceData.length,
          // workItems: workItemData.length,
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
      await this.prisma.org.deleteMany({});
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

  /**
   * Log test data table for easy API testing
   */
  private async logTestDataTable(
    tenants: any[],
    projects: any[],
    users: any[],
    orgs: any[],
    apiKeys: any[]
  ): Promise<void> {
    console.log("\n╔═══════════════════════════════════════════════════════╗");
    console.log("║           TEST DATA FOR API TESTING                 ║");
    console.log("╚═══════════════════════════════════════════════════════╝");
    console.log("═".repeat(80));

    console.log(`\nSample Tenant:`);
    console.log(`  ID:   ${tenants[0].id}`);
    console.log(`  Name: ${tenants[0].name}`);

    console.log(`\nSample Organization:`);
    console.log(`  ID:   ${orgs[0].id}`);
    console.log(`  Name: ${orgs[0].name}`);

    console.log(`\nSample User:`);
    console.log(`  ID:   ${users[0].id}`);
    console.log(`  Name: ${users[0].firstName} ${users[0].lastName || ''}`);

    console.log(`\nSample Project:`);
    console.log(`  ID:        ${projects[0].id}`);
    console.log(`  Name:      ${projects[0].name}`);
    console.log(`  Tenant ID: ${projects[0].tenantId}`);

    console.log("\n" + "═".repeat(80));
    console.log("Copy these values for your API test script:\n");
    console.log(`TENANT_ID="${tenants[0].id}"`);
    console.log(`ORG_ID="${orgs[0].id}"`);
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
