import { faker } from "@faker-js/faker";
import { BaseSeeder } from "./base-seeder";
import { Workspace, Org } from "@/db/client/client";

export class WorkspaceSeeder extends BaseSeeder {
  private workspaces: Workspace[] = [];
  private orgs: Org[] = [];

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
   * Set orgs (dependency injection)
   */
  setOrgs(orgs: Org[]): void {
    this.orgs = orgs;
  }

  /**
   * Seed base data - creates the Test Workspace
   */
  async seedBaseData(): Promise<Workspace[]> {
    if (this.orgs.length === 0) {
      throw new Error("OrganizationSeeder must run before WorkspaceSeeder");
    }

    // Find the Test Organization
    const testOrg = this.orgs.find(org => org.slug === "test-org");
    if (!testOrg) {
      throw new Error("Test Organization not found");
    }

    const testWorkspace = await this.createTestWorkspace(testOrg);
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
  private async createTestWorkspace(testOrg: Org): Promise<Workspace> {
    // Check if Test Workspace already exists
    const existingWorkspace = await this.prisma.workspace.findFirst({
      where: { 
        orgId: testOrg.id,
        name: "Test Workspace"
      },
    });

    if (existingWorkspace) {
      this.logger.info("Test Workspace already exists", { 
        workspaceId: existingWorkspace.id,
        orgId: testOrg.id 
      });
      return existingWorkspace;
    }

    const workspace = await this.prisma.workspace.create({
      data: {
        id: this.generateUUID(),
        orgId: testOrg.id,
        name: "Test Workspace",
        description: "Default workspace for testing and development",
        createdAt: new Date(),
      },
    });

    this.logger.info("Created Test Workspace", { 
      workspaceId: workspace.id,
      orgId: testOrg.id 
    });
    return workspace;
  }

  /**
   * Create additional test workspaces for all organizations
   */
  private async createTestWorkspaces(): Promise<Workspace[]> {
    const workspaces: Workspace[] = [];

    for (const org of this.orgs) {
      // Create 1-3 workspaces per organization
      const workspaceCount = faker.number.int({ min: 1, max: 3 });

      for (let i = 0; i < workspaceCount; i++) {
        const name = faker.company.buzzPhrase();
        const description = faker.lorem.paragraph();

        const workspace = await this.prisma.workspace.create({
          data: {
            id: this.generateUUID(),
            orgId: org.id,
            name: `${name} ${i + 1}`, // Ensure unique name within org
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
