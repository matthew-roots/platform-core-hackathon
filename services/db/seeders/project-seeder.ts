import { faker } from "@faker-js/faker";
import { ProjectModel, OrganizationModel, UserModel } from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class ProjectSeeder extends BaseSeeder {
  private organizations: OrganizationModel[] = [];
  private users: UserModel[] = [];

  get name(): string {
    return "Project";
  }

  /**
   * Set organizations for project creation
   */
  setOrganizations(organizations: OrganizationModel[]): void {
    this.organizations = organizations;
  }

  /**
   * Set users for project user assignment
   */
  setUsers(users: UserModel[]): void {
    this.users = users;
  }

  async seedBaseData(): Promise<ProjectModel[]> {
    // No base projects required - all projects are organization-specific
    return [];
  }

  async seedTestData(): Promise<ProjectModel[]> {
    if (this.organizations.length === 0) return [];

    const projects: ProjectModel[] = [];
    const { projects: projectConfig } = this.config.dataAmounts;

    for (const organization of this.organizations) {
      const projectCount = faker.helpers.rangeToNumber({
        min: projectConfig.min,
        max: projectConfig.max,
      });

      for (let i = 0; i < projectCount; i++) {
        const projectData = {
          id: this.generateUUID(),
          name: `${faker.company.name()} Project`,
          organizationId: organization.id,
          ...this.created(),
          ...this.updated(),
          ...this.deleted(),
        };

        try {
          const project = await this.prisma.project.create({
            data: projectData,
          });
          projects.push(project);

          // Assign users to project
          await this.createProjectUsers(project, organization);
        } catch (error) {
          this.logger.error("Failed to create test project", {
            error,
            data: projectData,
          });
        }
      }
    }

    return projects;
  }

  private async createProjectUsers(
    project: ProjectModel,
    organization: OrganizationModel,
  ): Promise<void> {
    if (this.users.length === 0) return;

    // Assign 1-3 random users to the project
    const usersToAssign = faker.helpers.arrayElements(this.users, {
      min: 1,
      max: Math.min(3, this.users.length),
    });

    for (const user of usersToAssign) {
      try {
        // Check if project user already exists
        const exists = await this.recordExists(this.prisma.projectUser, {
          userId: user.id,
          organizationId: organization.id,
          projectId: project.id,
        });

        if (!exists) {
          await this.prisma.projectUser.create({
            data: {
              userId: user.id,
              organizationId: organization.id,
              projectId: project.id,
              ...this.created(),
              ...this.updated(),
              ...this.deleted(),
            },
          });
        }
      } catch (error) {
        this.logger.error("Failed to create project user", {
          error,
          userId: user.id,
          projectId: project.id,
          organizationId: organization.id,
        });
      }
    }
  }
}
