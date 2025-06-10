// encore exec -- npx tsx ./seed-new.ts

import { prisma } from "./connection";
import { SeedOrchestrator } from "./seed-orchestrator";
import log from "encore.dev/log";

const logger = log.with({ component: "seed-main" });

/**
 * Main seeding function
 */
async function main() {
  const orchestrator = new SeedOrchestrator(prisma);
  
  try {
    // Get environment from command line args or detect
    const environment = process.argv[2]; // e.g., npm run db:seed development
    
    logger.info("Starting database seeding process", { 
      environment: environment || 'auto-detected',
      args: process.argv.slice(2),
    });

    await orchestrator.seed(environment);
    
    logger.info("Database seeding completed successfully");
  } catch (error) {
    logger.error("Database seeding failed", { error });
    process.exit(1);
  } finally {
    // Disconnect from the database
    await prisma.$disconnect();
  }
}

/**
 * Handle reset command
 */
async function reset() {
  const orchestrator = new SeedOrchestrator(prisma);
  
  try {
    const environment = process.argv[3]; // e.g., npm run db:seed reset development
    
    logger.info("Starting database reset and seeding", { 
      environment: environment || 'auto-detected',
    });

    await orchestrator.reset(environment);
    
    logger.info("Database reset and seeding completed successfully");
  } catch (error) {
    logger.error("Database reset and seeding failed", { error });
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Handle clear command
 */
async function clear() {
  const orchestrator = new SeedOrchestrator(prisma);
  
  try {
    logger.info("Starting database clearing");

    await orchestrator.clear();
    
    logger.info("Database clearing completed successfully");
  } catch (error) {
    logger.error("Database clearing failed", { error });
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Command handling
const command = process.argv[2];

switch (command) {
  case 'reset':
    reset();
    break;
  case 'clear':
    clear();
    break;
  case 'help':
  case '--help':
  case '-h':
    console.log(`
Database Seeding Commands:

  npx tsx ./seed-new.ts [environment]     - Seed database for environment
  npx tsx ./seed-new.ts reset [env]       - Clear and reseed database  
  npx tsx ./seed-new.ts clear             - Clear all seeded data
  npx tsx ./seed-new.ts help              - Show this help

Environments:
  - development (default)
  - test
  - production
  - local

Examples:
  npx tsx ./seed-new.ts                   - Seed with auto-detected environment
  npx tsx ./seed-new.ts development       - Seed development environment
  npx tsx ./seed-new.ts reset test        - Reset and seed test environment
  npx tsx ./seed-new.ts clear             - Clear all data
`);
    break;
  default:
    main();
    break;
}
