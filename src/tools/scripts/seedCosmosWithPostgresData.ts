#!/usr/bin/env tsx
// scripts/seedCosmosWithPostgresData.ts
// Run with: encore exec -- npx tsx ./scripts/seedCosmosWithPostgresData.ts
// This script seeds Cosmos DB using existing PostgreSQL data for consistency

import { PrismaClient } from "@/services/db/client/client";
import { CosmosSeeder, createSeedConfig } from "@/services/db/seeders";
import log from "encore.dev/log";

async function main() {
  const logger = log.with({ component: "cosmos-seed-script" });

  logger.info(
    "🌱 Starting Cosmos DB seeding with PostgreSQL data consistency...",
  );

  const config = createSeedConfig();
  const prisma = new PrismaClient();

  try {
    // Check if PostgreSQL has data first
    const tenantCount = await prisma.tenant.count({
      where: { deletedAt: null },
    });
    const projectCount = await prisma.project.count({
      where: { deletedAt: null },
    });
    const userCount = await prisma.user.count({ where: { deletedAt: null } });

    if (tenantCount === 0 || projectCount === 0 || userCount === 0) {
      logger.warn(
        "Missing PostgreSQL data - please run PostgreSQL seeders first",
        {
          tenants: tenantCount,
          projects: projectCount,
          users: userCount,
        },
      );

      logger.info("To seed PostgreSQL data first, run:");
      logger.info("encore exec -- npx tsx ./src/db/seed.ts");

      process.exit(1);
    }

    logger.info("PostgreSQL data found", {
      tenants: tenantCount,
      projects: projectCount,
      users: userCount,
    });

    // Run Cosmos seeder
    const cosmosSeeder = new CosmosSeeder(prisma, config);
    await cosmosSeeder.run();

    logger.info("🎉 Cosmos DB seeding completed successfully!");
  } catch (error) {
    logger.error("💥 Cosmos DB seeding failed", {
      error: error instanceof Error ? error.message : error,
    });

    if (error instanceof Error && error.message.includes("ECONNREFUSED")) {
      logger.info("🔧 Cosmos DB connection failed. Make sure:");
      logger.info("  1. Cosmos DB emulator is running (if using local)");
      logger.info("  2. Azure Cosmos DB is accessible (if using cloud)");
      logger.info("  3. Environment variables are set correctly");
    }

    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
main()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error("Script failed:", error);
    process.exit(1);
  });
