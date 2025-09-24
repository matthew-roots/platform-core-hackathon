import { faker } from "@faker-js/faker";
import { BaseSeeder } from "./base-seeder";
import { Workspace, Organization } from "@/db/client/client";

export class WorkspaceSeeder extends BaseSeeder {
  private workspaces: Workspace[] = [];
  private organizations: Organization[] = [];

  get name(): string {
    return "WorkspaceSeeder";
  }

  /**
   * Get created workspaces
   */
  getWorkspaces(): Workspace[] {
    return this.workspaces;
  }

  /**
   * Set organizations (dependency injection)
   */
  setOrganizations(organizations: Organization[]): void {
    this.organizations = organizations;
  }

  /**
   * Seed base data - creates the Test Workspace
   */
  async seedBaseData(): Promise<Workspace[]> {
    if (this.organizations.length === 0) {
      throw new Error("OrganizationSeeder must run before WorkspaceSeeder");
    }

    // Find the Test Organization
    const testOrganization = this.organizations[0];
    if (!testOrganization) {
      throw new Error("Test Organization not found");
    }

    const testWorkspace = await this.createTestWorkspace(testOrganization);
    return [testWorkspace];
  }

  /**
   * Seed test data - creates additional workspaces
   */
  async seedTestData(): Promise<Workspace[]> {
    // Only create the base Test Workspace, no additional test workspaces
    return [];
  }

  /**
   * Run the seeder and collect all workspaces
   */
  async run(): Promise<{ base: Workspace[]; test: Workspace[] }> {
    const result = await super.run();
    this.workspaces = [...result.base, ...result.test];
    return result;
  }

  /**
   * Create the Test Workspace for the Test Organization
   */
  private async createTestWorkspace(
    testOrganization: Organization,
  ): Promise<Workspace> {
    // Check if Test Workspace already exists
    const existingWorkspace = await this.prisma.workspace.findFirst({
      where: {
        organizationId: testOrganization.id,
        name: "Test Workspace",
      },
    });

    if (existingWorkspace) {
      this.logger.info("Test Workspace already exists", {
        workspaceId: existingWorkspace.id,
        organizationId: testOrganization.id,
      });
      return existingWorkspace;
    }

    const workspace = await this.prisma.workspace.create({
      data: {
        id: this.generateUUID(),
        organizationId: testOrganization.id,
        name: "Test Workspace",
        description: "Default workspace for testing and development",
        createdAt: new Date(),
      },
    });

    this.logger.info("Created Test Workspace", {
      workspaceId: workspace.id,
      organizationId: testOrganization.id,
    });
    return workspace;
  }

  /**
   * Create additional test workspaces for all organizations
   */
  private async createTestWorkspaces(): Promise<Workspace[]> {
    const workspaces: Workspace[] = [];

    for (const organization of this.organizations) {
      // Create 1-3 workspaces per organization
      const workspaceCount = faker.number.int({ min: 1, max: 3 });

      for (let i = 0; i < workspaceCount; i++) {
        const name = faker.company.buzzPhrase();
        const description = faker.lorem.paragraph();

        const workspace = await this.prisma.workspace.create({
          data: {
            id: this.generateUUID(),
            organizationId: organization.id,
            name: `${name} ${i + 1}`, // Ensure unique name within organization
            description,
            createdAt: faker.date.past({ years: 1 }),
          },
        });

        workspaces.push(workspace);
      }
    }

    this.logger.info(`Created ${workspaces.length} test workspaces`);
    return workspaces;
  }
}
