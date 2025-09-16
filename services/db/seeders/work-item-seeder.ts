// db/seeders/work-item-seeder.ts
// Postgres seeder for work-item data

import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
import { ItemStatus, FileCategory } from "@/db/client/enums";
import { PrismaClient } from "@/db/client/client";
import { TenantModel, ProjectModel, UserModel, OrgModel } from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";
import type { SeedConfig } from "./config";

// Status values for work items (now using enum)

export class WorkItemSeeder extends BaseSeeder {
  private tenants: TenantModel[] = [];
  private projects: ProjectModel[] = [];
  private users: UserModel[] = [];
  private orgs: OrgModel[] = [];
  private workspaces: any[] = [];
  private projectUserMap: Map<string, UserModel[]> = new Map();
  private seedLogger = log.with({ component: "work-item-seeder" });

  constructor(prisma: PrismaClient, config: SeedConfig) {
    super(prisma, config);
    faker.seed(config.defaults.fakerSeed);
  }

  /**
   * Set tenants from other seeders
   */
  setTenants(tenants: TenantModel[]): void {
    this.tenants = tenants;
  }

  /**
   * Set projects from other seeders
   */
  setProjects(projects: ProjectModel[]): void {
    this.projects = projects;
  }

  /**
   * Set users from other seeders
   */
  setUsers(users: UserModel[]): void {
    this.users = users;
  }

  /**
   * Set organizations from other seeders
   */
  setOrgs(orgs: OrgModel[]): void {
    this.orgs = orgs;
  }

  /**
   * Set workspaces from other seeders
   */
  setWorkspaces(workspaces: any[]): void {
    this.workspaces = workspaces;
  }

  get name(): string {
    return "WorkItem";
  }

  async seedBaseData(): Promise<any[]> {
    this.seedLogger.info("Work item statuses are now enum-based, no base data seeding required");
    return [];
  }

  async seedTestData(): Promise<any[]> {
    if (!this.config.generateTestData) {
      this.seedLogger.info("Skipping work item test data generation", {
        environment: this.config.environment,
      });
      return [];
    }

    this.seedLogger.info("Starting work item seeding...");

    // Use data passed from orchestrator instead of loading from DB
    if (
      this.tenants.length === 0 ||
      this.projects.length === 0 ||
      this.users.length === 0 ||
      this.orgs.length === 0 ||
      this.workspaces.length === 0
    ) {
      this.seedLogger.warn(
        "Missing required data - ensure tenants, projects, users, organizations, and workspaces are set before seeding work items",
        {
          tenants: this.tenants.length,
          projects: this.projects.length,
          users: this.users.length,
          orgs: this.orgs.length,
          workspaces: this.workspaces.length,
        },
      );
      return [];
    }

    // Build project-user mapping from provided data
    await this.buildProjectUserMapping();

    const workItems = await this.seedWorkItems();

    this.seedLogger.info("Work item seeding completed", {
      workItemsCreated: workItems.length,
      tenantsUsed: this.tenants.length,
      projectsUsed: this.projects.length,
      usersUsed: this.users.length,
    });

    return workItems;
  }

  private async buildProjectUserMapping(): Promise<void> {
    this.seedLogger.info("Building project-user mapping from provided data...");

    try {
      // Build project-user mapping from existing ProjectUser records
      const projectIds = this.projects.map((p) => p.id);
      const projectUsers = await this.prisma.projectUser.findMany({
        where: {
          projectId: { in: projectIds },
          deletedAt: null,
        },
      });

      // Group project users by project
      for (const project of this.projects) {
        const projectUserIds = projectUsers
          .filter((pu) => pu.projectId === project.id)
          .map((pu) => pu.userId);

        const users = this.users.filter((u) => projectUserIds.includes(u.id));
        this.projectUserMap.set(project.id, users);
      }

      this.seedLogger.info("Project-user mapping built", {
        projectUserMappings: this.projectUserMap.size,
      });
    } catch (error) {
      this.seedLogger.error("Failed to build project-user mapping", { error });
      throw error;
    }
  }

  private async seedWorkItems(): Promise<any[]> {
    this.seedLogger.info("Seeding work items...");

    const workItems = [];
    const itemsPerProject = this.getItemsPerProject();

    for (let index = 0; index < this.projects.length; index++) {
      const project = this.projects[index];
      this.seedLogger.info(
        `Creating work items for project ${index + 1}/${this.projects.length}`,
        {
          projectName: project.name,
          projectId: project.id,
        },
      );

      for (let i = 0; i < itemsPerProject; i++) {
        try {
          // Ensure at least 2 items per project are QUEUED for testing getNextItem
          const forceQueued = i < 2;
          const workItem = await this.createWorkItem(
            project as ProjectModel & { tenant: TenantModel },
            forceQueued,
          );
          workItems.push(workItem);

          // Create tags for this work item
          await this.createTagsForWorkItem(workItem);

          // Create documents for this work item
          await this.createDocumentsForWorkItem(workItem);

          this.seedLogger.info(`Created work item #${workItem.displayId}`, {
            id: workItem.id,
            projectName: project.name,
            status: forceQueued ? "QUEUED" : "random",
          });
        } catch (error) {
          this.seedLogger.error("Error creating work item", {
            error,
            projectId: project.id,
          });
          throw error;
        }
      }
    }

    this.seedLogger.info("Work items creation completed", {
      totalItems: workItems.length,
      projects: this.projects.length,
    });

    return workItems;
  }

  private async createWorkItem(
    project: ProjectModel & { tenant: TenantModel },
    forceQueued: boolean = false,
  ) {
    const projectUsers = this.projectUserMap.get(project.id) || [];
    const allUsers = projectUsers.length > 0 ? projectUsers : this.users;

    const assignedTo = faker.helpers.arrayElement(allUsers);
    const assignedBy = faker.helpers.arrayElement(allUsers);
    const lastUpdatedBy = faker.helpers.arrayElement(allUsers);

    const availableStatuses = [
      ItemStatus.QUEUED,
      ItemStatus.IN_PROGRESS,
      ItemStatus.DEFERRED,
      ItemStatus.REVIEW,
      ItemStatus.COMPLETE,
      ItemStatus.CLOSED,
      ItemStatus.FAILED,
    ];

    let status: ItemStatus;
    if (forceQueued) {
      status = ItemStatus.QUEUED;
    } else {
      status = faker.helpers.arrayElement(availableStatuses);
    }


    // Use transaction to ensure displayId is allocated atomically
    return await this.prisma.$transaction(async (tx) => {
      // Get or create project counter
      const counter = await tx.projectCounter.upsert({
        where: {
          tenantId_projectId: {
            tenantId: project.tenantId,
            projectId: project.id,
          },
        },
        update: {
          lastValue: {
            increment: 1,
          },
        },
        create: {
          tenantId: project.tenantId,
          projectId: project.id,
          lastValue: 1,
        },
      });

      // Create the work item
      const workItem = await tx.item.create({
        data: {
          tenantId: project.tenantId,
          orgId: this.orgs[0].id, // Use first available organization
          displayId: counter.lastValue,
          projectId: project.id,
          flowExecutionId: faker.string.uuid(), // Generate a fake flow execution ID for seeding
          assignedTo: assignedTo.id,
          assignedBy: assignedBy.id,
          lastUpdatedBy: lastUpdatedBy.id,
          status: status,
        },
      });

      return workItem;
    });
  }

  private async createTagsForWorkItem(workItem: any): Promise<void> {
    const tagCount = faker.number.int({ min: 0, max: 3 });
    const tagValues = [
      "urgent",
      "review-needed",
      "automation-ready",
      "client-priority",
      "escalated",
      "blocked",
    ];

    for (let i = 0; i < tagCount; i++) {
      await this.prisma.itemTag.create({
        data: {
          tenantId: workItem.tenantId,
          itemId: workItem.id,
          value: faker.helpers.arrayElement(tagValues),
        },
      });
    }
  }

  private async createDocumentsForWorkItem(workItem: any): Promise<void> {
    const docCount = faker.number.int({ min: 0, max: 2 });
    
    // Find a workspace that belongs to the same organization
    const orgWorkspace = this.workspaces.find(ws => ws.orgId === this.orgs[0].id);
    const workspaceId = orgWorkspace ? orgWorkspace.id : this.workspaces[0]?.id || faker.string.uuid();

    for (let i = 0; i < docCount; i++) {
      await this.prisma.file.create({
        data: {
          orgId: this.orgs[0].id, // Use first available organization
          workspaceId: workspaceId, // Use appropriate workspace
          filename: faker.system.fileName(),
          category: FileCategory.DOCUMENT_PROCESSING,
          mimeType: 'application/pdf',
          storageId: faker.internet.url(), // Changed from storageUri to storageId
          fileSize: BigInt(faker.number.int({ min: 1000, max: 1000000 })),
          metadata: {},
          createdBy: faker.string.uuid(), // Required field - using a random UUID
          itemTenantId: workItem.tenantId,
          itemId: workItem.id,
        },
      });
    }
  }

  private getItemsPerProject(): number {
    switch (this.config.environment) {
      case "test":
        return 2;
      case "development":
      case "local":
        return 5;
      default:
        return 3;
    }
  }
}
