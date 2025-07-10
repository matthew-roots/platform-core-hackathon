// scripts/initCosmos.ts
import { PartitionKeyKind, TriggerOperation, TriggerType } from "@azure/cosmos";
import { getCosmosConfig } from "../src/work-item/infrastructure/config/cosmos.config";

async function main() {
  const { client, databaseId } = getCosmosConfig();

  const { database } = await client.databases.createIfNotExists({
    id: databaseId,
  });

  // Main work items container - partitioned by tenantId for multi-tenancy
  // Contains work items with embedded project info, status, tags, and documents
  await database.containers.createIfNotExists({
    id: "Items",
    partitionKey: {
      kind: PartitionKeyKind.MultiHash,
      paths: ["/tenantId"],
      version: 2,
    },
    indexingPolicy: {
      automatic: true,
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
    partitionKey: {
      kind: PartitionKeyKind.MultiHash,
      paths: ["/projectId"],
      version: 2,
    },
    indexingPolicy: {
      automatic: true,
      indexingMode: "consistent",
      includedPaths: [{ path: "/*" }],
    },
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
