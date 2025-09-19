// db/seeders/cosmos-seeder.ts
// Cosmos DB seeder that leverages existing organization, project, and user data from PostgreSQL seeders

import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
import { WorkItemStatus } from "@roots-ai/platform-types/work-item-status";
import { getCosmosConfig } from "@/work-item/infrastructure/config/cosmos.config";
import { PrismaClient } from "@/db/client/client";
import { OrganizationModel, ProjectModel, UserModel } from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";
import { createSeedConfig } from "./config";
import type { SeedConfig } from "./config";

// Status mapping for embedded status objects
const statusMap = new Map([
  [WorkItemStatus.QUEUED, { statusId: 1, statusName: "QUEUED" }],
  [WorkItemStatus.IN_PROGRESS, { statusId: 2, statusName: "IN_PROGRESS" }],
  [WorkItemStatus.AUTOMATED, { statusId: 3, statusName: "AUTOMATED" }],
  [
    WorkItemStatus.REQUIRES_REVIEW,
    { statusId: 4, statusName: "REQUIRES_REVIEW" },
  ],
  [
    WorkItemStatus.SYSTEM_EXCEPTION,
    { statusId: 5, statusName: "SYSTEM_EXCEPTION" },
  ],
  [WorkItemStatus.RETRYING, { statusId: 6, statusName: "RETRYING" }],
  [
    WorkItemStatus.MANUALLY_CLOSED,
    { statusId: 7, statusName: "MANUALLY_CLOSED" },
  ],
  [WorkItemStatus.DEFERRED, { statusId: 8, statusName: "DEFERRED" }],
]);

// Document type for work items with embedded data
interface WorkItemDocument {
  organizationId: string;
  documentType: "Item";
  displayId?: number;
  projectId: string;
  projectName: string;
  automationId: string;
  clientId?: string;
  data: Record<string, any>;
  assignedTo?: string;
  assignedBy?: string;
  locked: boolean;
  lockedBy?: string;
  priority: number;
  lastUpdatedBy?: string;
  status: {
    statusId: number;
    statusName: string;
  };
  attempts: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  nextReviewDate?: string;
  tags: Array<{
    id: string;
    value: string;
    createdAt: string;
    updatedAt: string;
  }>;
  documents: Array<{
    id: string;
    name: string;
    url: string;
    mimeType: string;
    size: number;
    createdAt: string;
  }>;
}

export class CosmosSeeder extends BaseSeeder {
  private cosmosDatabase: any;
  private organizations: OrganizationModel[] = [];
  private projects: ProjectModel[] = [];
  private users: UserModel[] = [];
  private projectUserMap: Map<string, UserModel[]> = new Map();
  private projectDisplayIdCounters: Map<string, number> = new Map();
  private seedLogger = log.with({ component: "cosmos-seeder" });

  constructor(prisma: PrismaClient, config: SeedConfig) {
    super(prisma, config);

    try {
      const { client, databaseId } = getCosmosConfig();
      this.cosmosDatabase = client.database(databaseId);
      faker.seed(config.defaults.fakerSeed);
    } catch (error) {
      this.seedLogger.error("Failed to initialize Cosmos DB connection", {
        error: error instanceof Error ? error.message : error,
      });
      throw new Error(
        "Cosmos DB initialization failed. Please check your Cosmos DB configuration and ensure the service is running.",
      );
    }
  }

  get name(): string {
    return "Cosmos";
  }

  async seedBaseData(): Promise<any[]> {
    return [];
  }

  async seedTestData(): Promise<any[]> {
    if (!this.config.generateTestData) {
      this.seedLogger.info("Skipping Cosmos test data generation", {
        environment: this.config.environment,
      });
      return [];
    }

    this.seedLogger.info(
      "Starting Cosmos DB seeding with PostgreSQL data consistency",
    );
    await this.loadPostgreSQLData();

    if (this.organizations.length === 0) {
      this.seedLogger.warn(
        "No organizations found in PostgreSQL - skipping Cosmos seeding",
      );
      return [];
    }

    const workItems = await this.seedWorkItems();
    await this.queryAndDisplaySample();

    this.seedLogger.info("Cosmos DB seeding completed", {
      workItemsCreated: workItems.length,
      organizationsUsed: this.organizations.length,
      projectsUsed: this.projects.length,
      usersUsed: this.users.length,
    });

    return workItems;
  }

  private async loadPostgreSQLData(): Promise<void> {
    this.seedLogger.info("Loading PostgreSQL data for consistency...");

    try {
      this.organizations = await this.prisma.organization.findMany({
        where: { deletedAt: null },
      });

      this.projects = await this.prisma.project.findMany({
        where: { deletedAt: null },
        include: { organization: true },
      });

      this.users = await this.prisma.user.findMany({
        where: { deletedAt: null },
      });

      // Build project-user mapping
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

      this.seedLogger.info("PostgreSQL data loaded", {
        organizations: this.organizations.length,
        projects: this.projects.length,
        users: this.users.length,
        projectUserMappings: this.projectUserMap.size,
      });

      if (
        this.organizations.length === 0 ||
        this.projects.length === 0 ||
        this.users.length === 0
      ) {
        throw new Error(
          "Missing required PostgreSQL data. Please run the PostgreSQL seeders first.",
        );
      }
    } catch (error) {
      this.seedLogger.error("Failed to load PostgreSQL data", {
        error: error instanceof Error ? error.message : error,
      });
      throw error;
    }
  }

  private async allocateDisplayId(projectId: string): Promise<number> {
    // Get current counter for this project, starting at 1 for the first item
    const currentCounter = this.projectDisplayIdCounters.get(projectId) || 0;
    const displayId = currentCounter + 1;

    // Update the counter for next allocation
    this.projectDisplayIdCounters.set(projectId, displayId);

    return displayId;
  }

  private async createWorkItem(
    project: ProjectModel & { organization: OrganizationModel },
  ): Promise<WorkItemDocument> {
    const projectUsers = this.projectUserMap.get(project.id) || [];
    const allUsers = projectUsers.length > 0 ? projectUsers : this.users;

    const assignedTo = faker.helpers.arrayElement(allUsers);
    const assignedBy = faker.helpers.arrayElement(allUsers);
    const isLocked = faker.datatype.boolean(0.2);
    const lockedBy = isLocked ? faker.helpers.arrayElement(allUsers) : null;
    const lastUpdatedBy = faker.helpers.arrayElement(allUsers);

    const nextItemStatuses = [
      WorkItemStatus.QUEUED,
      WorkItemStatus.DEFERRED,
      WorkItemStatus.RETRYING,
    ];
    const otherStatuses = [
      WorkItemStatus.IN_PROGRESS,
      WorkItemStatus.AUTOMATED,
      WorkItemStatus.REQUIRES_REVIEW,
      WorkItemStatus.SYSTEM_EXCEPTION,
      WorkItemStatus.MANUALLY_CLOSED,
    ];

    const useNextItemStatus = faker.datatype.boolean(0.6);
    const statusId = useNextItemStatus
      ? faker.helpers.arrayElement(nextItemStatuses)
      : faker.helpers.arrayElement(otherStatuses);

    const status = statusMap.get(statusId)!;
    const displayId = await this.allocateDisplayId(project.id);

    const tagCount = faker.number.int({ min: 0, max: 3 });
    const tags = Array.from({ length: tagCount }, () => ({
      id: faker.string.uuid(),
      value: faker.helpers.arrayElement([
        "urgent",
        "review-needed",
        "automation-ready",
        "client-priority",
        "escalated",
        "blocked",
      ]),
      createdAt: faker.date.recent().toISOString(),
      updatedAt: faker.date.recent().toISOString(),
    }));

    const docCount = faker.number.int({ min: 0, max: 2 });
    const documents = Array.from({ length: docCount }, () => ({
      id: faker.string.uuid(),
      name: faker.system.fileName(),
      url: faker.internet.url(),
      mimeType: faker.helpers.arrayElement([
        "application/pdf",
        "image/jpeg",
        "text/plain",
      ]),
      size: faker.number.int({ min: 1024, max: 5242880 }),
      createdAt: faker.date.recent().toISOString(),
    }));

    let nextReviewDate: string | undefined = undefined;
    if (useNextItemStatus && !isLocked) {
      const hasReviewDate = faker.datatype.boolean(0.3);
      if (hasReviewDate) {
        nextReviewDate = faker.date.past().toISOString();
      }
    } else {
      const hasReviewDate = faker.datatype.boolean(0.4);
      if (hasReviewDate) {
        nextReviewDate = faker.date.future().toISOString();
      }
    }

    return {
      organizationId: project.organizationId,
      documentType: "Item",
      displayId,
      projectId: project.id,
      projectName: project.name,
      automationId: faker.string.uuid(),
      clientId: faker.string.uuid(),
      data: {
        formData: {
          customer_name: faker.person.fullName(),
          customer_email: faker.internet.email(),
          request_type: faker.helpers.arrayElement([
            "support",
            "billing",
            "technical",
          ]),
          priority_level: faker.helpers.arrayElement(["low", "medium", "high"]),
          estimated_duration: faker.number.int({ min: 30, max: 480 }),
        },
      },
      assignedTo: assignedTo.id,
      assignedBy: assignedBy.id,
      locked: isLocked,
      lockedBy: lockedBy?.id || assignedTo.id,
      priority: faker.helpers.arrayElement([1, 2, 3, 4, 5]),
      lastUpdatedBy: lastUpdatedBy.id,
      status: status,
      attempts: faker.number.int({ min: 1, max: 5 }),
      createdAt: faker.date.recent().toISOString(),
      updatedAt: faker.date.recent().toISOString(),
      nextReviewDate: nextReviewDate,
      tags,
      documents,
    };
  }

  private async seedWorkItems(): Promise<WorkItemDocument[]> {
    this.seedLogger.info(
      "Seeding work items with embedded project info and local display ID allocation...",
    );
    const workItemsContainer = this.cosmosDatabase.container("Items");

    const workItems: WorkItemDocument[] = [];
    const itemsPerProject = this.getItemsPerProject();

    // Initialize display ID counters for all projects
    for (const project of this.projects) {
      this.projectDisplayIdCounters.set(project.id, 0);
    }

    for (let index = 0; index < this.projects.length; index++) {
      const project = this.projects[index];
      this.seedLogger.info(
        `Creating items for project ${index + 1}/${this.projects.length}`,
        {
          projectName: project.name,
          projectId: project.id,
        },
      );

      for (let i = 0; i < itemsPerProject; i++) {
        try {
          const workItem = await this.createWorkItem(
            project as ProjectModel & { organization: OrganizationModel },
          );
          await workItemsContainer.items.create(workItem);
          workItems.push(workItem);

          this.seedLogger.info(`Created work item #${workItem.displayId}`, {
            status: workItem.status.statusName,
            tags: workItem.tags.length,
            documents: workItem.documents.length,
            projectName: workItem.projectName,
          });
        } catch (error: any) {
          if (error.code === 409) {
            this.seedLogger.warn("Work item already exists", {
              projectId: project.id,
            });
          } else {
            this.seedLogger.error("Error creating work item", {
              error: error.message,
              projectId: project.id,
            });
            throw error;
          }
        }
      }
    }

    // After all work items are created, seed the ProjectCounter container
    await this.seedProjectCounters();

    this.seedLogger.info("Work items creation completed", {
      totalItems: workItems.length,
      projects: this.projects.length,
    });

    return workItems;
  }

  private async seedProjectCounters(): Promise<void> {
    this.seedLogger.info("Seeding ProjectCounter container...");
    const projectCounters = this.cosmosDatabase.container("ProjectCounter");

    for (const [projectId, currentDisplayId] of this.projectDisplayIdCounters) {
      try {
        const counterDoc = {
          projectId: projectId,
          nextDisplayId: currentDisplayId + 1, // Next available ID
        };

        await projectCounters.items.create(counterDoc);
        this.seedLogger.info(`Created counter for project ${projectId}`, {
          projectId,
          nextDisplayId: counterDoc.nextDisplayId,
          itemsCreated: currentDisplayId,
        });
      } catch (error: any) {
        if (error.code === 409) {
          this.seedLogger.warn("Project counter already exists", {
            projectId,
          });
        } else {
          this.seedLogger.error("Error creating project counter", {
            error: error.message,
            projectId,
          });
          throw error;
        }
      }
    }

    this.seedLogger.info("ProjectCounter seeding completed", {
      projectsProcessed: this.projectDisplayIdCounters.size,
    });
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

  private async queryAndDisplaySample(): Promise<void> {
    this.seedLogger.info("Querying sample data...");
    const workItemsContainer = this.cosmosDatabase.container("Items");

    // Query without ORDER BY to avoid composite index issues
    // Note: ARRAY_LENGTH is not supported in Cosmos DB SQL, so we'll get the full objects
    const { resources: items } = await workItemsContainer.items
      .query({
        query: `
          SELECT c.displayId, c.projectName, c.status.statusName, c.priority, 
                 c.tags, c.documents, c.assignedTo
          FROM c 
          WHERE c.documentType = 'Item'
        `,
      })
      .fetchAll();

    // Process the items to add tag and document counts
    const processedItems = items.map((item: any) => ({
      displayId: item.displayId,
      projectName: item.projectName,
      statusName: item.status?.statusName,
      priority: item.priority,
      tagCount: item.tags?.length || 0,
      docCount: item.documents?.length || 0,
      assignedTo: item.assignedTo,
    }));

    this.seedLogger.info(
      "Sample work items created with PostgreSQL consistency",
      {
        totalItems: items.length,
        sampleItems: processedItems.slice(0, 10),
      },
    );

    if (this.organizations.length > 0) {
      const firstOrganization = this.organizations[0];
      const { resources: organizationItems } = await workItemsContainer.items
        .query({
          query:
            "SELECT c.displayId, c.projectName, c.status.statusName FROM c WHERE c.organizationId = @organizationId",
          parameters: [
            { name: "@organizationId", value: firstOrganization.id },
          ],
        })
        .fetchAll();

      this.seedLogger.info(
        `Items for organization "${firstOrganization.name}"`,
        {
          organizationId: firstOrganization.id,
          itemCount: organizationItems.length,
          items: organizationItems,
        },
      );
    }

    const projectCounters = this.cosmosDatabase.container("ProjectCounter");
    const { resources: counters } = await projectCounters.items
      .query({ query: "SELECT c.projectId, c.nextDisplayId FROM c" })
      .fetchAll();

    this.seedLogger.info("Project counter status", {
      counters,
      totalCounters: counters.length,
      expectedCounters: this.projects.length,
    });
  }
}

// Standalone execution capability
async function runCosmosSeeder() {
  const config = createSeedConfig();
  const prisma = new PrismaClient();

  try {
    const seeder = new CosmosSeeder(prisma, config);
    await seeder.run();

    console.log("🎉 Cosmos seeding process finished");
    process.exit(0);
  } catch (error) {
    console.error("💥 Cosmos seeding failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run if this file is executed directly (ES module equivalent)
if (import.meta.url === `file://${process.argv[1]}`) {
  runCosmosSeeder();
}
