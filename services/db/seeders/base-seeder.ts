import { faker } from "@faker-js/faker";
import { PrismaClient } from "@/services/db/client/client";
import { SeedConfig } from "./config";
import log from "encore.dev/log";
import {
  generateTestUUID,
  getTestSystemUserId,
} from "!tests/utils/uuid-helpers";

// Global flag to ensure faker seed is only set once
let fakerInitialized = false;

export abstract class BaseSeeder {
  protected prisma: PrismaClient;
  protected config: SeedConfig;
  protected logger = log.with({ component: "seeder" });

  constructor(prisma: PrismaClient, config: SeedConfig) {
    this.prisma = prisma;
    this.config = config;

    // Initialize faker with consistent seed only once globally
    if (!fakerInitialized) {
      faker.seed(config.defaults.fakerSeed);
      fakerInitialized = true;
    }
  }

  /**
   * Get seeder name for logging
   */
  abstract get name(): string;

  /**
   * Generate UUID appropriate for the environment
   * Uses test UUID for test data, regular UUID for production data
   */
  protected generateUUID(): string {
    return this.config.generateTestData
      ? generateTestUUID()
      : faker.string.uuid();
  }

  /**
   * Get system user ID appropriate for the environment
   */
  protected getSystemUserId(): string {
    return this.config.generateTestData
      ? getTestSystemUserId()
      : this.config.defaults.defaultUserId;
  }

  /**
   * Seed base/required data (should be idempotent)
   */
  abstract seedBaseData(): Promise<any[]>;

  /**
   * Seed test/development data (optional, not idempotent)
   */
  async seedTestData(): Promise<any[]> {
    return [];
  }

  /**
   * Run the seeder
   */
  async run(): Promise<{ base: any[]; test: any[] }> {
    this.logger.info(`Starting ${this.name} seeder`, {
      environment: this.config.environment,
      generateTestData: this.config.generateTestData,
    });

    try {
      // Always seed base data
      const baseData = await this.seedBaseData();
      this.logger.info(`${this.name}: Base data seeded`, {
        count: baseData.length,
      });

      // Seed test data if configured
      let testData: any[] = [];
      if (this.config.generateTestData) {
        testData = await this.seedTestData();
        this.logger.info(`${this.name}: Test data seeded`, {
          count: testData.length,
        });
      }

      return { base: baseData, test: testData };
    } catch (error) {
      this.logger.error(`${this.name}: Seeding failed`, { error });
      throw error;
    }
  }

  /**
   * Helper for generating creation metadata
   */
  protected created(byDefaultUser: boolean = false): {
    createdAt: Date;
    createdBy: string;
  } {
    return {
      createdAt: faker.date.past(),
      createdBy: byDefaultUser
        ? this.config.defaults.defaultUserId
        : this.getRandomUserId(),
    };
  }

  /**
   * Helper for generating update metadata
   */
  protected updated(probability: number = 0.3): {
    updatedAt: Date | null;
    updatedBy: string | null;
  } {
    const shouldUpdate =
      this.config.generateTestData && faker.datatype.boolean(probability);

    return {
      updatedAt: shouldUpdate ? faker.date.recent() : null,
      updatedBy: shouldUpdate ? this.getRandomUserId() : null,
    };
  }

  /**
   * Helper for generating deletion metadata
   */
  protected deleted(probability: number = 0.1): {
    deletedAt: Date | null;
    deletedBy: string | null;
  } {
    const shouldDelete =
      this.config.generateTestData && faker.datatype.boolean(probability);

    return {
      deletedAt: shouldDelete ? faker.date.recent() : null,
      deletedBy: shouldDelete ? this.getRandomUserId() : null,
    };
  }

  /**
   * Get a random user ID (to be overridden by subclasses if needed)
   */
  protected getRandomUserId(): string {
    return generateTestUUID();
  }

  /**
   * Check if record exists (for idempotent base data seeding)
   */
  protected async recordExists(model: any, where: any): Promise<boolean> {
    try {
      const record = await model.findFirst({ where });
      return !!record;
    } catch (error) {
      this.logger.error("Error checking record existence", { error, where });
      return false;
    }
  }

  /**
   * Upsert base data (idempotent operation)
   */
  protected async upsertBaseData<T>(
    model: any,
    data: any,
    where: any,
  ): Promise<T> {
    try {
      return await model.upsert({
        where,
        update: {}, // Don't update existing base data
        create: data,
      });
    } catch (error) {
      this.logger.error("Error upserting base data", { error, where });
      throw error;
    }
  }
}
