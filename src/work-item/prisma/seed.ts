// Run with: encore exec -- npx tsx ./seed.ts

import { faker } from "@faker-js/faker";
import { PrismaClient } from "./client";

// Initialize Prisma client
const prisma = new PrismaClient();

// Set a consistent seed for reproducible data
faker.seed(42);

// Define WorkItemStatus enum as specified
enum WorkItemStatus {
  QUEUED = 1,
  IN_PROGRESS = 2,
  AUTOMATED = 3,
  REQUIRES_REVIEW = 4,
  SYSTEM_EXCEPTION = 5,
  RETRTYING = 6, // Note: there's a typo in the enum name (RETRTYING)
  MANUALLY_CLOSED = 7,
  DEFERRED = 8,
}

// Helper to convert enum to array for seeding
const statusValues = Object.entries(WorkItemStatus)
  .filter(([key]) => isNaN(Number(key)))
  .map(([key, value]) => ({
    id: value as number,
    statusName: key
  }));

// Number of items to create per project
const ITEMS_PER_PROJECT = 5;

// Generate single tenant and 3 projects
const tenantId = faker.string.uuid();
const projectIds = Array.from({ length: 3 }, () => faker.string.uuid());
const userIds = Array.from({ length: 4 }, () => faker.string.uuid());
const automationIds = Array.from({ length: 2 }, () => faker.string.uuid());

// Function to create a work item for a specific project
function createItem(projectId: string) {
  const assignedTo = faker.helpers.arrayElement(userIds);
  const assignedBy = faker.helpers.arrayElement(userIds);
  const lockedBy = faker.helpers.arrayElement([...userIds, null]);
  const lastUpdatedBy = faker.helpers.arrayElement(userIds);
  
  return {
    id: faker.string.uuid(),
    tenantId: tenantId,
    projectId: projectId,
    automationId: faker.helpers.arrayElement(automationIds),
    clientId: `client-${faker.string.alphanumeric(8)}`,
    data: {
      field1: faker.lorem.word(),
      field2: faker.number.int({ min: 1, max: 100 }),
      notes: faker.lorem.sentence(),
      metadata: {
        source: faker.helpers.arrayElement(['email', 'web', 'api', 'import']),
        timestamp: faker.date.recent().toISOString()
      }
    },
    assignedTo: assignedTo,
    assignedBy: assignedBy,
    locked: !!lockedBy,
    lockedBy: lockedBy || userIds[0], // Default to first user if not locked
    priority: faker.helpers.arrayElement([1, 2, 3, 4, 5]),
    lastUpdatedBy: lastUpdatedBy,
    statusId: faker.helpers.arrayElement(Object.values(WorkItemStatus).filter(v => typeof v === 'number')) as number,
    attempts: faker.number.int({ min: 1, max: 5 }),
    updatedAt: faker.date.recent(),
  };
}

// Function to create tags for an item
function createTags(itemId: string, count: number) {
  return Array.from({ length: count }, () => ({
    id: faker.string.uuid(),
    tenantId: tenantId,
    value: faker.helpers.arrayElement([
      'urgent', 'high-priority', 'needs-attention', 
      'complex', 'simple', 'follow-up', 'escalated',
      'vip-client', 'recurring-issue', 'new-client'
    ]),
    itemId: itemId,
    updatedAt: faker.date.recent(),
  }));
}

// Function to create documents for an item
function createDocuments(itemId: string, count: number) {
  return Array.from({ length: count }, () => ({
    id: faker.string.uuid(),
    documentId: `doc-${faker.string.alphanumeric(10)}`,
    tenantId: tenantId,
    itemId: itemId,
    updatedAt: faker.date.recent(),
  }));
}

async function seed() {
  try {
    // First insert the statuses if they don't exist
    console.log("Seeding status values...");
    for (const status of statusValues) {
      await prisma.status.upsert({
        where: { id: status.id },
        update: {},
        create: status,
      });
    }
    console.log(`✅ Inserted ${statusValues.length} statuses`);
    
    console.log("Generating work items for 3 projects...");
    
    // Create items for each project
    let totalItems = 0;
    
    for (const projectId of projectIds) {
      console.log(`Creating items for project ${projectId}`);
      
      // Generate items for this project
      for (let i = 0; i < ITEMS_PER_PROJECT; i++) {
        const item = createItem(projectId);
        const insertedItem = await prisma.item.create({ data: item });
        totalItems++;
        
        // Create 0-2 tags for each item
        const tagCount = faker.number.int({ min: 0, max: 2 });
        if (tagCount > 0) {
          const tags = createTags(insertedItem.id, tagCount);
          await prisma.tags.createMany({
            data: tags,
          });
          console.log(`  Added ${tagCount} tags to item ${insertedItem.displayId}`);
        }
        
        // Create 0-1 documents for each item
        const docCount = faker.number.int({ min: 0, max: 1 });
        if (docCount > 0) {
          const docs = createDocuments(insertedItem.id, docCount);
          await prisma.documents.createMany({
            data: docs,
          });
          console.log(`  Added ${docCount} documents to item ${insertedItem.displayId}`);
        }
        
        console.log(`  Created item #${insertedItem.displayId} for project ${projectId}`);
      }
    }
    
    console.log(`✅ Inserted ${totalItems} work items across 3 projects`);
    console.log(`✅ All data belongs to tenant: ${tenantId}`);
    
  } catch (error) {
    console.error("❌ Error seeding database:", error);
  } finally {
    // Disconnect Prisma client
    await prisma.$disconnect();
  }
}

// Run the seed function
seed()
  .then(() => console.log("✅ Seeding completed successfully"))
  .catch((error) => console.error("❌ Seeding failed:", error));