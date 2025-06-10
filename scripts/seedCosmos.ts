// scripts/seedCosmos.ts
// Run with: encore exec -- npx tsx ./scripts/seedCosmos.ts
// To open UI in powershell run ```powershell.exe start https://localhost:8081/_explorer/index.html```

import { faker } from "@faker-js/faker";
import { getCosmosConfig } from '../src/work-item/infrastructure/config/cosmos.config';

// Initialize Cosmos client using the configuration system
const { client, databaseId } = getCosmosConfig();
const database = client.database(databaseId);

// Set a consistent seed for reproducible data
faker.seed(42);

// Define WorkItemStatus enum (matching your PostgreSQL schema)
enum WorkItemStatus {
  QUEUED = 1,
  IN_PROGRESS = 2,
  AUTOMATED = 3,
  REQUIRES_REVIEW = 4,
  SYSTEM_EXCEPTION = 5,
  RETRYING = 6,
  MANUALLY_CLOSED = 7,
  DEFERRED = 8,
}

// Status mapping for embedded status objects
const statusMap = new Map([
  [WorkItemStatus.QUEUED, { statusId: 1, statusName: "QUEUED" }],
  [WorkItemStatus.IN_PROGRESS, { statusId: 2, statusName: "IN_PROGRESS" }],
  [WorkItemStatus.AUTOMATED, { statusId: 3, statusName: "AUTOMATED" }],
  [WorkItemStatus.REQUIRES_REVIEW, { statusId: 4, statusName: "REQUIRES_REVIEW" }],
  [WorkItemStatus.SYSTEM_EXCEPTION, { statusId: 5, statusName: "SYSTEM_EXCEPTION" }],
  [WorkItemStatus.RETRYING, { statusId: 6, statusName: "RETRYING" }],
  [WorkItemStatus.MANUALLY_CLOSED, { statusId: 7, statusName: "MANUALLY_CLOSED" }],
  [WorkItemStatus.DEFERRED, { statusId: 8, statusName: "DEFERRED" }],
]);

// Generate test data constants
const tenantId = faker.string.uuid();
const projectData = Array.from({ length: 3 }, () => ({
  projectId: faker.string.uuid(),
  name: faker.company.name(),
  description: faker.lorem.paragraph()
}));
const userIds = Array.from({ length: 4 }, () => faker.string.uuid());
const automationIds = Array.from({ length: 2 }, () => faker.string.uuid());
const ITEMS_PER_PROJECT = 5;

// Document type for work items with embedded data (NoSQL optimized)
interface WorkItemDocument {
  id?: string;
  tenantId: string;
  documentType: "Item";
  displayId?: number;
  
  // Embedded project information (no separate container needed!)
  projectId: string;
  
  automationId: string;
  clientId?: string;
  data: Record<string, any>;
  assignedTo?: string;
  assignedBy?: string;
  locked: boolean;
  lockedBy?: string;
  priority: number;
  lastUpdatedBy?: string;
  
  // Embedded status object (no lookup needed!)
  status: {
    statusId: number;
    statusName: string;
  };
  
  attempts: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  nextReviewDate?: string;
  
  // Embedded collections for NoSQL optimization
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

// Function to allocate a display ID using the stored procedure
async function allocateDisplayId(projectId: string, tenantId: string): Promise<number> {
  const projectCounters = database.container('ProjectCounter');
  
  try {
    const { resource } = await projectCounters.scripts.storedProcedure('allocateDisplayId')
      .execute(projectId, [projectId, tenantId]);
    
    return resource.displayId;
  } catch (error: any) {
    console.error(`Failed to allocate display ID for project ${projectId}:`, error);
    throw error;
  }
}

// Function to create a work item document with embedded project info and allocated display ID
async function createWorkItem(project: typeof projectData[0]): Promise<WorkItemDocument> {
  const assignedTo = faker.helpers.arrayElement(userIds);
  const assignedBy = faker.helpers.arrayElement(userIds);
  
  // For better testing: make most items unlocked (20% chance of being locked)
  const isLocked = faker.datatype.boolean(0.2);
  const lockedBy = isLocked ? faker.helpers.arrayElement(userIds) : null;
  const lastUpdatedBy = faker.helpers.arrayElement(userIds);
  
  // For better testing: bias towards statuses that work with getNextItem
  // 60% chance of getting a "next item" compatible status
  const nextItemStatuses = [WorkItemStatus.QUEUED, WorkItemStatus.DEFERRED, WorkItemStatus.RETRYING];
  const otherStatuses = [WorkItemStatus.IN_PROGRESS, WorkItemStatus.AUTOMATED, WorkItemStatus.REQUIRES_REVIEW, WorkItemStatus.SYSTEM_EXCEPTION, WorkItemStatus.MANUALLY_CLOSED];
  
  const useNextItemStatus = faker.datatype.boolean(0.6);
  const statusId = useNextItemStatus 
    ? faker.helpers.arrayElement(nextItemStatuses)
    : faker.helpers.arrayElement(otherStatuses);
    
  const status = statusMap.get(statusId)!;
  
  // Allocate display ID using stored procedure
  const displayId = await allocateDisplayId(project.projectId, tenantId);
  
  // Create embedded tags (0-3 tags per item)
  const tagCount = faker.number.int({ min: 0, max: 3 });
  const tags = Array.from({ length: tagCount }, () => ({
    id: faker.string.uuid(),
    value: faker.helpers.arrayElement([
      'urgent', 'review-needed', 'automation-ready', 
      'client-priority', 'escalated', 'blocked'
    ]),
    createdAt: faker.date.recent().toISOString(),
    updatedAt: faker.date.recent().toISOString()
  }));

  // Create embedded documents (0-2 documents per item)
  const docCount = faker.number.int({ min: 0, max: 2 });
  const documents = Array.from({ length: docCount }, () => ({
    id: faker.string.uuid(),
    name: faker.system.fileName(),
    url: faker.internet.url(),
    mimeType: faker.helpers.arrayElement(['application/pdf', 'image/jpeg', 'text/plain']),
    size: faker.number.int({ min: 1024, max: 5242880 }), // 1KB to 5MB
    createdAt: faker.date.recent().toISOString()
  }));

  // For better testing: Set nextReviewDate to null or past date for eligible items
  let nextReviewDate: string | undefined = undefined;
  if (useNextItemStatus && !isLocked) {
    // 70% chance of null, 30% chance of past date for available items
    const hasReviewDate = faker.datatype.boolean(0.3);
    if (hasReviewDate) {
      nextReviewDate = faker.date.past().toISOString(); // Past date
    }
  } else {
    // For other items, 40% chance of having a review date (could be future)
    const hasReviewDate = faker.datatype.boolean(0.4);
    if (hasReviewDate) {
      nextReviewDate = faker.date.future().toISOString();
    }
  }

  return {
    // id: faker.string.uuid(),
    tenantId,
    documentType: "Item",
    displayId,
    projectId:  project.projectId,
    automationId: faker.helpers.arrayElement(automationIds),
    clientId: faker.string.uuid(),
    data: {
      formData: {
        customer_name: faker.person.fullName(),
        customer_email: faker.internet.email(),
        request_type: faker.helpers.arrayElement(['support', 'billing', 'technical']),
        priority_level: faker.helpers.arrayElement(['low', 'medium', 'high']),
        estimated_duration: faker.number.int({ min: 30, max: 480 }) // minutes
      }
    },
    assignedTo: assignedTo,
    assignedBy: assignedBy,
    locked: isLocked,
    lockedBy: lockedBy || userIds[0],
    priority: faker.helpers.arrayElement([1, 2, 3, 4, 5]),
    lastUpdatedBy: lastUpdatedBy,
    status: status, // Embedded status object - no lookup needed!
    attempts: faker.number.int({ min: 1, max: 5 }),
    createdAt: faker.date.recent().toISOString(),
    updatedAt: faker.date.recent().toISOString(),
    nextReviewDate: nextReviewDate,
    tags,
    documents
  };
}

async function seedWorkItems() {
  console.log("Seeding work items with embedded project info and stored procedure display ID allocation...");
  const workItemsContainer = database.container('Items');
  
  let totalItems = 0;
  
  for (const [index, project] of projectData.entries()) {
    console.log(`\nCreating items for project ${index + 1}/3: "${project.name}" (${project.projectId})`);
    
    for (let i = 0; i < ITEMS_PER_PROJECT; i++) {
      const workItem = await createWorkItem(project);
      
      try {
        await workItemsContainer.items.create(workItem);
        totalItems++;
        
        const tagCount = workItem.tags.length;
        const docCount = workItem.documents.length;
        
        console.log(`  ✅ Created work item #${workItem.displayId} (${workItem.status.statusName}) with ${tagCount} tags and ${docCount} documents`);
      } catch (error: any) {
        if (error.code === 409) {
          console.log(`  ⚠️  Work item already exists: ${workItem.id}`);
        } else {
          console.error(`  ❌ Error creating work item: ${error.message}`);
          throw error;
        }
      }
    }
  }
  
  console.log(`\n✅ Created ${totalItems} work items across ${projectData.length} projects`);
}

async function queryAndDisplaySample() {
  console.log("\n📊 Querying sample data...");
  const workItemsContainer = database.container('Items');
  
  // Query work items for the tenant with embedded project and status info
  const { resources: items } = await workItemsContainer.items
    .query({
      query: "SELECT c.displayId, c.projectId as projectId, c.status.statusName, c.priority, ARRAY_LENGTH(c.tags) as tagCount, ARRAY_LENGTH(c.documents) as docCount FROM c WHERE c.tenantId = @tenantId AND c.documentType = 'Item' ORDER BY c.displayId",
      parameters: [{ name: "@tenantId", value: tenantId }]
    })
    .fetchAll();
  
  console.log("\nSample work items created (with embedded project info):");
  console.table(items.slice(0, 15));
  
  // Query by project name (now possible with embedded data!)
  const { resources: projectItems } = await workItemsContainer.items
    .query({
      query: "SELECT c.displayId, c.projectId, c.status.statusName FROM c WHERE c.tenantId = @tenantId",
      parameters: [
        { name: "@tenantId", value: tenantId }
      ]
    })
    .fetchAll();
  
  console.log(`\nItems for project "${projectData[0].name}":`);
  console.table(projectItems);
  
  // Query counter status
  const projectCounters = database.container('ProjectCounter');
  const { resources: counters } = await projectCounters.items
    .query({
      query: "SELECT c.projectId, c.nextDisplayId FROM c"
    })
    .fetchAll();
  
  console.log(`\nProject counter status:`);
  console.table(counters);
}

async function seed() {
  try {
    console.log(`🌱 Starting Cosmos DB seeding with streamlined NoSQL design... (Database: ${databaseId})`);
    console.log(`📋 Tenant ID: ${tenantId}`);
    console.log(`📁 Projects: ${projectData.length} projects with embedded metadata`);
    console.log(`👥 User IDs: ${userIds.length} users`);
    console.log(`🤖 Automation IDs: ${automationIds.length} automations`);
    console.log(`📊 Status: ${statusMap.size} status types (embedded, no lookups!)`);
    console.log(`🔧 Display ID allocation: Atomic stored procedure per project`);
    console.log(`💡 Design: Project info embedded directly in work items\n`);
    
    // Log project information
    console.log("📁 Projects to be used:");
    projectData.forEach((p, i) => {
      console.log(`  ${i + 1}. "${p.name}" (${p.projectId})`);
    });
    console.log("");
    
    // Seed work items with embedded project information
    await seedWorkItems();
    
    // Display sample results
    await queryAndDisplaySample();

    
  } catch (error) {
    console.error("❌ Error seeding Cosmos DB:", error);
    throw error;
  }
}

// Run the seed function
seed()
  .then(() => {
    console.log("🎉 Seeding process finished");
    process.exit(0);
  })
  .catch((error) => {
    console.error("💥 Seeding failed:", error);
    process.exit(1);
  });