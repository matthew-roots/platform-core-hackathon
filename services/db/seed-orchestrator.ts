import { PrismaClient } from "./client/client";
import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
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
  PersistenceSeeder,
  WorkItemSeeder,
  WorkspaceSeeder,
  ItemReviewSeeder,
  FieldExtractionSeeder,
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
      const { base: baseOrganizations, test: organizations } =
        await organizationSeeder.run();
      const allOrganizations = [...baseOrganizations, ...organizations];

      // 5. Workspaces (depend on organizations)
      const workspaceSeeder = new WorkspaceSeeder(this.prisma, config);
      workspaceSeeder.setOrganizations(organizations);
      const { base: baseWorkspaces, test: testWorkspaces } =
        await workspaceSeeder.run();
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
      flowSeeder.setOrganizations(organizations);
      flowSeeder.setProjects(projects);
      const { base: flows, test: testFlows } = await flowSeeder.run();
      const allFlows = [...flows, ...testFlows];

      // 8. API Keys (needs organizations, projects, and permissions)
      const apiKeySeeder = new ApiKeySeeder(this.prisma, config);
      apiKeySeeder.setOrganizations(organizations);
      apiKeySeeder.setProjects(projects);
      apiKeySeeder.setPermissions(permissions);
      // Pass project IDs with flows so API keys prioritize them
      const projectsWithFlows = [...new Set(allFlows.map((f) => f.projectId))];
      apiKeySeeder.setProjectsWithFlows(projectsWithFlows);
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

      // 10. Persistence data (needs organizations, flows, users, and projects)
      const persistenceSeeder = new PersistenceSeeder(this.prisma, config);
      persistenceSeeder.setOrganizations(organizations);
      persistenceSeeder.setFlows(allFlows);
      persistenceSeeder.setUsers(allUsers);
      persistenceSeeder.setProjects(projects);
      const { test: persistenceData } = await persistenceSeeder.run();
      const flowExecutions = persistenceSeeder.getFlowExecutions();
      this.logger.info("Flow executions created", {
        count: flowExecutions.length,
      });

      // 11. Documents - SKIPPED (DocumentSeeder needs to be rewritten for workflows.Document model)
      // const documentSeeder = new DocumentSeeder(this.prisma, config);
      // documentSeeder.setWorkspaces(allWorkspaces);
      // const { base: baseDocuments, test: testDocuments } = await documentSeeder.run();
      // const allDocuments = [...baseDocuments, ...testDocuments];
      // const allDocumentVersions = documentSeeder.getDocumentVersions();
      const allDocuments: any[] = [];
      const allDocumentVersions: any[] = [];

      // 12. Work Items (needs all PostgreSQL data to be seeded first)
      const workItemSeeder = new WorkItemSeeder(this.prisma, config);
      workItemSeeder.setOrganizations(organizations);
      workItemSeeder.setProjects(projects);
      workItemSeeder.setUsers(allUsers);
      workItemSeeder.setWorkspaces(allWorkspaces);
      workItemSeeder.setFlowExecutions(flowExecutions);
      const { base: baseWorkItemData, test: testWorkItems } =
        await workItemSeeder.run();
      const workItemData = [...baseWorkItemData, ...testWorkItems];

      // 13. Item Reviews (needs items and files)
      const itemReviewSeeder = new ItemReviewSeeder(this.prisma, config);
      itemReviewSeeder.setItems(workItemData); // Pass items to create reviews for
      // Get files created by work item seeder
      const files = await this.prisma.file.findMany({ take: 20 });
      itemReviewSeeder.setFiles(files);
      const { base: baseItemReviews, test: testItemReviews } =
        await itemReviewSeeder.run();
      const allItemReviews = [...baseItemReviews, ...testItemReviews];

      // 14. Field Extractions (needs item reviews)
      const fieldExtractionSeeder = new FieldExtractionSeeder(
        this.prisma,
        config,
      );
      fieldExtractionSeeder.setItemReviews(allItemReviews);
      const { base: baseFieldExtractions, test: testFieldExtractions } =
        await fieldExtractionSeeder.run();
      const allFieldExtractions = [
        ...baseFieldExtractions,
        ...testFieldExtractions,
      ];
      const allFieldVersions = fieldExtractionSeeder.getFieldVersions();

      // 15. Optionally link some items to document versions and field versions
      if (config.generateTestData && workItemData.length > 0) {
        // Link some items to document versions - SKIPPED (DocumentVersions not being created)
        // if (allDocumentVersions.length > 0) {
        //   const itemsToUpdate = faker.helpers.arrayElements(workItemData, Math.min(5, workItemData.length));
        //   for (let i = 0; i < itemsToUpdate.length && i < allDocumentVersions.length; i++) {
        //     await this.prisma.item.update({
        //       where: {
        //         itemId: {
        //           organizationId: itemsToUpdate[i].organizationId,
        //           id: itemsToUpdate[i].id,
        //         },
        //       },
        //       data: {
        //         documentVersionId: allDocumentVersions[i].id,
        //         agentSummary: faker.lorem.paragraph(),
        //         agentProcessingTime: faker.number.int({ min: 500, max: 5000 }),
        //       },
        //     });
        //   }
        // }

        // Link some other items to field versions
        if (allFieldVersions.length > 0) {
          const itemsToUpdate = faker.helpers.arrayElements(
            workItemData,
            Math.min(5, workItemData.length),
          );
          for (
            let i = 0;
            i < itemsToUpdate.length && i < allFieldVersions.length;
            i++
          ) {
            await this.prisma.item.update({
              where: {
                itemId: {
                  organizationId: itemsToUpdate[i].organizationId,
                  id: itemsToUpdate[i].id,
                },
              },
              data: {
                fieldVersionId: allFieldVersions[i].id,
              },
            });
          }
        }
      }

      // Summary
      this.logger.info("Database seeding completed successfully", {
        environment: config.environment,
        summary: {
          identityProviders: allProviders.length,
          permissions: permissions.length,
          users: allUsers.length,
          organizations: allOrganizations.length,
          workspaces: allWorkspaces.length,
          roles: allRoles.length,
          projects: projects.length,
          flows: allFlows.length,
          apiKeys: apiKeys.length,
          userOrganizationRelations: userOrganizationRelations.length,
          persistenceData: persistenceData.length,
          documents: allDocuments.length,
          documentVersions: allDocumentVersions.length,
          workItems: workItemData.length,
          itemReviews: allItemReviews.length,
          fieldExtractions: allFieldExtractions.length,
          fieldVersions: allFieldVersions.length,
        },
      });
      if (apiKeys.length > 0) {
        await this.logApiKeysTable(apiKeys, projects, apiKeySeeder);
      }

      // Print environment variables at the end in color
      if (
        allOrganizations.length > 0 &&
        projects.length > 0 &&
        allUsers.length > 0
      ) {
        const projectsWithFlows = [
          ...new Set(allFlows.map((f) => f.projectId)),
        ];
        await this.logEnvironmentVariables(
          allOrganizations,
          projects,
          allUsers,
          apiKeys,
          projectsWithFlows,
          apiKeySeeder,
        );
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
      await this.prisma.artifact.deleteMany({});
      await this.prisma.item.deleteMany({});
      await this.prisma.stepExecution.deleteMany({});
      await this.prisma.flowExecution.deleteMany({});

      await this.prisma.flow.deleteMany({});

      // Then clear existing data
      // Work item related tables first
      // Field extraction related tables first
      await this.prisma.fieldVersion.deleteMany({});
      await this.prisma.fieldExtraction.deleteMany({});
      await this.prisma.itemReview.deleteMany({});

      // Document related tables
      await this.prisma.documentVersion.deleteMany({});
      await this.prisma.document.deleteMany({});

      // Work item related tables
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
   * Log environment variables for API testing at the end
   */
  private async logEnvironmentVariables(
    organizations: any[],
    projects: any[],
    users: any[],
    apiKeys: any[],
    projectsWithFlows: string[] = [],
    apiKeySeeder?: any,
  ): Promise<void> {
    // ANSI color codes
    const cyan = "\x1b[36m";
    const green = "\x1b[32m";
    const yellow = "\x1b[33m";
    const reset = "\x1b[0m";
    const bold = "\x1b[1m";

    // Show project with flows if available, otherwise projects[0]
    const sampleProject = projectsWithFlows[0]
      ? projects.find((p) => p.id === projectsWithFlows[0]) || projects[0]
      : projects[0];
    const sampleOrg =
      organizations.find((o) => o.id === sampleProject.organizationId) ||
      organizations[0];

    // Get the first workspace for this organization
    const sampleWorkspace = await this.prisma.workspace.findFirst({
      where: { organizationId: sampleOrg.id },
    });

    // Get the first API key (which should have the sample project)
    const firstApiKey = apiKeys[0];
    const fullApiKey = apiKeySeeder?.getFullApiKey(firstApiKey?.id);

    console.log(`\n${bold}${cyan}${"═".repeat(80)}${reset}`);
    console.log(
      `${bold}${green}Copy these values to your local .env file:${reset}\n`,
    );
    if (fullApiKey) {
      console.log(`${yellow}ENCORE_API_KEY${reset}=${fullApiKey}`);
    }
    console.log(`${yellow}ORGANIZATION_ID${reset}=${sampleOrg.id}`);
    console.log(`${yellow}USER_ID${reset}=${users[0].id}`);
    console.log(`${yellow}PROJECT_ID${reset}=${sampleProject.id}`);
    if (sampleWorkspace) {
      console.log(`${yellow}WORKSPACE_ID${reset}=${sampleWorkspace.id}`);
    }
    console.log(`${bold}${cyan}${"═".repeat(80)}${reset}\n`);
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
          console.log(`  ${scope}: ${actions.join(", ")}`);
        });
      } else {
        console.log("Permissions: None");
      }
    });

    console.log("\n" + "═".repeat(80));
    console.log(`Total API Keys: ${data.length}\n`);
  }
}
