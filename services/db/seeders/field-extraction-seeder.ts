import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
import { FieldStatus, CreatedByType } from "@/db/client/enums";
import { PrismaClient } from "@/db/client/client";
import { BaseSeeder } from "./base-seeder";
import type { SeedConfig } from "./config";

export class FieldExtractionSeeder extends BaseSeeder {
  private itemReviews: any[] = [];
  private fieldExtractions: any[] = [];
  private fieldVersions: any[] = [];
  private seedLogger = log.with({ component: "field-extraction-seeder" });

  // Simulated field names for variety in test data
  private fieldNames = [
    "invoice_number",
    "invoice_date",
    "due_date",
    "vendor_name",
    "vendor_address",
    "total_amount",
    "tax_amount",
    "subtotal",
    "payment_terms",
    "po_number",
    "line_items",
    "customer_name",
    "customer_id",
    "description",
    "notes",
  ];

  constructor(prisma: PrismaClient, config: SeedConfig) {
    super(prisma, config);
    faker.seed(config.defaults.fakerSeed);
  }

  setItemReviews(itemReviews: any[]): void {
    this.itemReviews = itemReviews;
  }

  getFieldExtractions(): any[] {
    return this.fieldExtractions;
  }

  getFieldVersions(): any[] {
    return this.fieldVersions;
  }

  get name(): string {
    return "FieldExtraction";
  }

  async seedBaseData(): Promise<any[]> {
    this.seedLogger.info("No base data required for field extractions");
    return [];
  }

  async seedTestData(): Promise<any[]> {
    if (!this.config.generateTestData) {
      this.seedLogger.info("Skipping field extraction test data generation", {
        environment: this.config.environment,
      });
      return [];
    }

    this.seedLogger.info("Starting field extraction seeding...");

    if (this.itemReviews.length === 0) {
      this.seedLogger.warn("No item reviews provided, loading from database");
      this.itemReviews = await this.prisma.itemReview.findMany({
        take: 10,
      });
    }

    if (this.itemReviews.length === 0) {
      this.seedLogger.warn("No item reviews found to create field extractions for");
      return [];
    }

    for (const itemReview of this.itemReviews) {
      // Create 5-15 field extractions per item review
      const fieldCount = faker.number.int({ min: 5, max: Math.min(15, this.fieldNames.length) });
      const selectedFields = faker.helpers.arrayElements(this.fieldNames, fieldCount);

      for (const fieldName of selectedFields) {
        const status = faker.helpers.arrayElement([
          FieldStatus.PENDING,
          FieldStatus.EXTRACTED,
          FieldStatus.REVIEWED,
          FieldStatus.APPROVED,
          FieldStatus.REJECTED,
        ]);

        const requiresReview = status === FieldStatus.EXTRACTED && faker.datatype.boolean(0.3);

        // Create field extraction without currentVersionId first
        const fieldExtraction = await this.prisma.fieldExtraction.create({
          data: {
            itemReviewId: itemReview.id,
            temporalActivityId: faker.datatype.boolean() ? faker.string.alphanumeric(10) : null,
            status,
            requiresReview,
            lastUpdated: new Date(),
          },
        });

        this.fieldExtractions.push(fieldExtraction);

        // Create 1-3 versions for each field extraction
        const versionCount = faker.number.int({ min: 1, max: 3 });
        let latestVersion = null;
        let parentVersionId = null;

        for (let v = 0; v < versionCount; v++) {
          const createdByType = faker.helpers.arrayElement([
            CreatedByType.SYSTEM,
            CreatedByType.USER,
            CreatedByType.AI,
            CreatedByType.MANUAL,
          ]);

          const fieldVersion: Awaited<ReturnType<typeof this.prisma.fieldVersion.create>> = await this.prisma.fieldVersion.create({
            data: {
              fieldExtractionId: fieldExtraction.id,
              status,
              valueData: this.generateFieldValue(fieldName),
              confidenceScore: faker.number.float({ min: 0.5, max: 1.0, multipleOf: 0.01 }),
              parentVersionId,
              createdByType,
              createdByUser: createdByType === CreatedByType.USER ? faker.internet.email() : null,
              temporalActivityId: faker.datatype.boolean() ? faker.string.alphanumeric(10) : null,
              sourceType: faker.helpers.arrayElement(["OCR", "ML_MODEL", "MANUAL_ENTRY", "RULE_ENGINE"]),
              sourceMetadata: {
                model: faker.helpers.arrayElement(["gpt-4", "claude-3", "custom-model"]),
                processingTime: faker.number.int({ min: 100, max: 5000 }),
                extractionMethod: faker.helpers.arrayElement(["regex", "nlp", "template", "manual"]),
                fieldName: fieldName,
              },
              changeReason: v > 0 ? faker.helpers.arrayElement([
                "Manual correction",
                "Confidence threshold not met",
                "User feedback",
                "Validation rule failed",
                "Updated by automation",
              ]) : null,
              diffData: v > 0 ? {
                previousValue: this.generateFieldValue(fieldName),
                changedBy: faker.internet.email(),
                changedAt: faker.date.recent().toISOString(),
              } : undefined,
            },
          });

          this.fieldVersions.push(fieldVersion);
          latestVersion = fieldVersion;
          parentVersionId = fieldVersion.id;

          this.seedLogger.info(`Created field version ${v + 1} for field ${fieldName}`, {
            fieldExtractionId: fieldExtraction.id,
            versionId: fieldVersion.id,
          });
        }

        // Update field extraction with current version
        if (latestVersion) {
          await this.prisma.fieldExtraction.update({
            where: { id: fieldExtraction.id },
            data: { currentVersionId: latestVersion.id },
          });
        }

        this.seedLogger.info(`Created field extraction for ${fieldName}`, {
          id: fieldExtraction.id,
          itemReviewId: itemReview.id,
          status,
          versions: versionCount,
        });
      }
    }

    this.seedLogger.info("Field extraction seeding completed", {
      fieldExtractionsCreated: this.fieldExtractions.length,
      fieldVersionsCreated: this.fieldVersions.length,
    });

    return this.fieldExtractions;
  }

  private generateFieldValue(fieldName: string): any {
    // Determine type based on field name
    if (fieldName.includes("invoice_number")) {
      return { value: `INV-${faker.number.int({ min: 10000, max: 99999 })}`, type: "string" };
    }
    if (fieldName.includes("vendor_name") || fieldName.includes("customer_name")) {
      return { value: faker.company.name(), type: "string" };
    }
    if (fieldName.includes("address")) {
      return { value: faker.location.streetAddress(), type: "string" };
    }
    if (fieldName.includes("po_number")) {
      return { value: `PO-${faker.number.int({ min: 1000, max: 9999 })}`, type: "string" };
    }
    if (fieldName.includes("date")) {
      return { value: faker.date.recent().toISOString(), type: "date" };
    }
    if (fieldName.includes("amount") || fieldName.includes("total") || fieldName.includes("subtotal")) {
      return { value: faker.number.float({ min: 100, max: 100000, multipleOf: 0.01 }), type: "number" };
    }
    if (fieldName.includes("tax")) {
      return { value: faker.number.float({ min: 0, max: 10000, multipleOf: 0.01 }), type: "number" };
    }
    if (fieldName === "line_items") {
      return {
        value: Array.from({ length: faker.number.int({ min: 1, max: 5 }) }, () => ({
          description: faker.commerce.productName(),
          quantity: faker.number.int({ min: 1, max: 100 }),
          unitPrice: faker.number.float({ min: 10, max: 1000, multipleOf: 0.01 }),
          total: faker.number.float({ min: 10, max: 10000, multipleOf: 0.01 }),
        })),
        type: "array"
      };
    }
    if (fieldName.includes("customer_id")) {
      return { value: `CUST-${faker.number.int({ min: 1000, max: 9999 })}`, type: "string" };
    }
    // Default case
    return { value: faker.lorem.sentence(), type: "string" };
  }
}