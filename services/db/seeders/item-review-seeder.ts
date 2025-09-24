import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
import { ReviewStatus } from "@/db/client/enums";
import { PrismaClient } from "@/db/client/client";
import { BaseSeeder } from "./base-seeder";
import type { SeedConfig } from "./config";

export class ItemReviewSeeder extends BaseSeeder {
  private items: any[] = [];
  private files: any[] = [];
  private flowExecutions: any[] = [];
  private itemReviews: any[] = [];
  private seedLogger = log.with({ component: "item-review-seeder" });

  constructor(prisma: PrismaClient, config: SeedConfig) {
    super(prisma, config);
    faker.seed(config.defaults.fakerSeed);
  }

  setItems(items: any[]): void {
    this.items = items;
  }

  setFiles(files: any[]): void {
    this.files = files;
  }

  setFlowExecutions(flowExecutions: any[]): void {
    this.flowExecutions = flowExecutions;
  }

  getItemReviews(): any[] {
    return this.itemReviews;
  }

  get name(): string {
    return "ItemReview";
  }

  async seedBaseData(): Promise<any[]> {
    this.seedLogger.info("No base data required for item reviews");
    return [];
  }

  async seedTestData(): Promise<any[]> {
    if (!this.config.generateTestData) {
      this.seedLogger.info("Skipping item review test data generation", {
        environment: this.config.environment,
      });
      return [];
    }

    this.seedLogger.info("Starting item review seeding...");

    // Need items to create reviews for
    if (this.items.length === 0) {
      this.seedLogger.warn("No items provided, loading from database");
      this.items = await this.prisma.item.findMany({
        take: 20,
      });
    }

    if (this.items.length === 0) {
      this.seedLogger.warn("No items found to create reviews for");
      return [];
    }

    // For now, get files from the database if not provided
    if (this.files.length === 0) {
      this.files = await this.prisma.file.findMany({
        take: 10,
      });
    }

    if (this.files.length === 0) {
      this.seedLogger.warn("No files found to create item reviews for");
      return [];
    }

    // Create flow executions if not provided (using dummy data for now)
    if (this.flowExecutions.length === 0) {
      // Create some dummy flow execution IDs since we don't have a flow_execution table yet
      this.flowExecutions = Array.from({ length: 5 }, () => ({
        id: faker.string.uuid(),
      }));
    }

    // Create 1-3 reviews per item for some items
    const itemsToReview = faker.helpers.arrayElements(
      this.items,
      Math.min(this.items.length, this.getItemReviewsCount())
    );

    for (const item of itemsToReview) {
      // Create 1-3 reviews per item
      const reviewCount = faker.number.int({ min: 1, max: 3 });

      for (let r = 0; r < reviewCount; r++) {
        const file = faker.helpers.arrayElement(this.files);
        const flowExecution = faker.helpers.arrayElement(this.flowExecutions);

        const status = faker.helpers.arrayElement([
          ReviewStatus.PENDING,
          ReviewStatus.IN_PROGRESS,
          ReviewStatus.SUBMITTED,
          ReviewStatus.COMPLETED,
          ReviewStatus.REJECTED,
        ]);

        const totalFields = faker.number.int({ min: 5, max: 30 });
        const requiredFields = faker.number.int({ min: 3, max: Math.min(totalFields, 15) });
        const completedFields = faker.number.int({ min: 0, max: totalFields });
        const fieldsNeedReview = faker.number.int({ min: 0, max: totalFields - completedFields });
        const completionPercentage = totalFields > 0 ? (completedFields / totalFields) * 100 : 0;

        const itemReview = await this.prisma.itemReview.create({
          data: {
            itemOrganizationId: item.organizationId,
            itemId: item.id,
            fileId: file.id,
            flowExecutionId: flowExecution.id,
            temporalActivityId: faker.datatype.boolean() ? faker.string.alphanumeric(10) : null,
            itemNumber: `ITEM-${faker.number.int({ min: 1000, max: 9999 })}`,
            status,
            agentName: faker.helpers.arrayElement(["extraction-agent", "validation-agent", "review-agent"]),
            agentVersion: faker.helpers.arrayElement(["v1.0.0", "v1.1.0", "v2.0.0"]),
            totalFields,
            completedFields,
            requiredFields,
            fieldsNeedReview,
            completionPercentage,
            assignedTo: faker.datatype.boolean() ? faker.internet.email() : null,
            submittedAt: status === ReviewStatus.SUBMITTED || status === ReviewStatus.COMPLETED ? faker.date.recent() : null,
            completedAt: status === ReviewStatus.COMPLETED ? faker.date.recent() : null,
          },
        });

        this.itemReviews.push(itemReview);

        this.seedLogger.info(`Created item review ${itemReview.itemNumber} for item ${item.displayId}`, {
          id: itemReview.id,
          itemId: item.id,
          status: itemReview.status,
        });
      }
    }

    this.seedLogger.info("Item review seeding completed", {
      itemReviewsCreated: this.itemReviews.length,
    });

    return this.itemReviews;
  }

  private getItemReviewsCount(): number {
    switch (this.config.environment) {
      case "test":
        return 3;
      case "development":
      case "local":
        return 10;
      default:
        return 5;
    }
  }
}