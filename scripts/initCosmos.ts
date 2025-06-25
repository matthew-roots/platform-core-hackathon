// scripts/initCosmos.ts
import { TriggerOperation, TriggerType } from "@azure/cosmos";
import { getCosmosConfig } from "./src/work-item/infrastructure/config/cosmos.config";

async function main() {
  const { client, databaseId } = getCosmosConfig();

  const { database } = await client.databases.createIfNotExists({
    id: databaseId,
  });

  // Main work items container - partitioned by tenantId for multi-tenancy
  // Contains work items with embedded project info, status, tags, and documents
  await database.containers.createIfNotExists({
    id: "Items",
    partitionKey: { paths: ["/tenantId"], version: 2 },
    indexingPolicy: {
      indexingMode: "consistent",
      includedPaths: [{ path: "/*" }],
      excludedPaths: [
        { path: "/data/*" }, // Exclude the flexible data field from indexing for performance
      ],
      compositeIndexes: [
        // Query by project and status
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/project/projectId", order: "ascending" },
          { path: "/status/statusId", order: "ascending" },
        ],
        // Query by assignee and creation date
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/assignedTo", order: "ascending" },
          { path: "/createdAt", order: "descending" },
        ],
        // Query by priority and last update
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/priority", order: "descending" },
          { path: "/updatedAt", order: "descending" },
        ],
        // Query by status across tenant
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/status/statusName", order: "ascending" },
          { path: "/updatedAt", order: "descending" },
        ],
        // Query by project name
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/projectName", order: "ascending" },
          { path: "/createdAt", order: "descending" },
        ],
        // Query by project name and displayId (for seeder sample queries)
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/projectName", order: "ascending" },
          { path: "/displayId", order: "ascending" },
        ],
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/priority", order: "descending" },
          { path: "/nextReviewDate", order: "descending" },
        ],
        // Support for getNextItem query - priority and creation date ordering
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/projectId", order: "ascending" },
          { path: "/locked", order: "ascending" },
          { path: "/priority", order: "ascending" },
          { path: "/createdAt", order: "ascending" },
        ],
        // Support for getNextItem query with status filtering
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/projectId", order: "ascending" },
          { path: "/status/statusId", order: "ascending" },
          { path: "/locked", order: "ascending" },
          { path: "/priority", order: "ascending" },
          { path: "/createdAt", order: "ascending" },
        ],
        // Support for getNextItem query with nextReviewDate filtering
        [
          { path: "/tenantId", order: "ascending" },
          { path: "/projectId", order: "ascending" },
          { path: "/nextReviewDate", order: "ascending" },
          { path: "/priority", order: "ascending" },
          { path: "/createdAt", order: "ascending" },
        ],
      ],
    },
  });

  // Project counters container - dedicated container for display ID counters only
  // Partitioned by projectId for optimal performance and isolation
  await database.containers.createIfNotExists({
    id: "ProjectCounter",
    partitionKey: { paths: ["/projectId"], version: 2 },
    indexingPolicy: {
      indexingMode: "consistent",
      includedPaths: [{ path: "/*" }],
    },
  });

  // Upload stored procedure to projectCounters container for atomic ID allocation
  const projectCounters = database.container("ProjectCounter");

  // Check if stored procedure already exists
  const sprocId = "allocateDisplayId";
  try {
    await projectCounters.scripts.storedProcedure(sprocId).read();
    console.log("✅ allocateDisplayId stored procedure already exists");
  } catch (error) {
    // Stored procedure doesn't exist, create it
    await projectCounters.scripts.storedProcedures.create({
      id: sprocId,
      body: `function allocateDisplayId(projectId) {
        const context = getContext();
        const collection = context.getCollection();
        const response = context.getResponse();
        
        if (!projectId) {
          throw new Error('projectId parameter is required');
        }
        
        // Query for the counter document for this project
        const query = {
          query: 'SELECT * FROM c WHERE c.projectId = @projectId',
          parameters: [{ name: '@projectId', value: projectId }]
        };
        
        const isAccepted = collection.queryDocuments(
          collection.getSelfLink(),
          query,
          function(err, documents) {
            if (err) throw err;
            
            if (documents.length === 0) {
              // First item for this project - create counter
              const counterDoc = {
                projectId: projectId,
                nextDisplayId: 2  // Next ID will be 2
              };
              
              const isAccepted = collection.createDocument(
                collection.getSelfLink(),
                counterDoc,
                function(err, doc) {
                  if (err) throw err;
                  response.setBody({ displayId: 1 });  // Return 1 for first item
                }
              );
              
              if (!isAccepted) throw new Error('Request timeout creating counter');
              
            } else {
              // Counter exists - increment and update
              const counter = documents[0];
              const currentDisplayId = counter.nextDisplayId;
              counter.nextDisplayId = currentDisplayId + 1;
              
              const isAccepted = collection.replaceDocument(
                counter._self,
                counter,
                function(err, doc) {
                  if (err) throw err;
                  response.setBody({ displayId: currentDisplayId });
                }
              );
              
              if (!isAccepted) throw new Error('Request timeout updating counter');
            }
          }
        );
        
        if (!isAccepted) throw new Error('Request timeout querying counter');
      }`,
    });
    console.log("✅ Created allocateDisplayId stored procedure");
  }

  console.log(
    `Cosmos database '${databaseId}' initialised with streamlined NoSQL containers ✨`,
  );
  console.log("📦 Containers created:");
  console.log(
    "  - items: Main container with embedded project info, status, tags, and documents",
  );
  console.log(
    "  - projectCounters: Dedicated container for display ID allocation only",
  );
  console.log("🔧 Stored procedures:");
  console.log(
    "  - allocateDisplayId: Atomic display ID allocation per project",
  );
  console.log(
    "💡 Design: Project metadata embedded in work items for optimal NoSQL performance",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
