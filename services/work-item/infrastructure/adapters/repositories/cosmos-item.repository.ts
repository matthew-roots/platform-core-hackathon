import log from "encore.dev/log";
import { CosmosClient, Container } from "@azure/cosmos";
import { v7 as uuidv7 } from "uuid";
import { useLocalCosmos } from "@/work-item/infrastructure/config/cosmos.config";
import {
  Item,
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import {
  ItemRepository,
  ItemFilters,
  ItemPaginated,
  NextItemFilters,
  ItemRepositoryCapabilities,
} from "@/work-item/domain/ports/repositories/item.repository";
import { IsUUID } from "@/types/validations";
import { getWorkItemStatusName } from "@roots-ai/platform-libraries/utils/work-item";
import { CosmosCounterService } from "@/work-item/infrastructure/adapters/services/cosmos-counter.service";
import { CounterService } from "@/work-item/domain/ports/services/counter.service";
import { TagFilteringService } from "@/work-item/domain/services/tag-filtering.service";

// System user UUID for operations not performed by a specific user
const SYSTEM_USER_ID = "00000000-0000-7000-8000-000000000000";

/**
 * Cosmos DB document structure for items
 * Based on the NoSQL design from initCosmos.ts with embedded project info
 */
interface CosmosItemDocument {
  id: string & IsUUID;
  organizationId: string & IsUUID;
  displayId?: number;
  projectId: string & IsUUID;
  automationId?: string & IsUUID;
  clientId?: string;
  data: Record<string, any>;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  locked: boolean;
  lockedBy?: string & IsUUID;
  priority: number;
  lastUpdatedBy?: string & IsUUID;
  status: {
    statusId: number;
    statusName?: string;
  };
  attempts: number;
  nextReviewDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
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
  _ts?: number; // Cosmos DB timestamp
}

/**
 * Cosmos DB implementation of the ItemRepository
 */
export class CosmosItemRepository implements ItemRepository {
  private itemsContainer: Container;
  private counterService: CounterService;
  private isLocalEnvironment: boolean;

  constructor(
    cosmosClient: CosmosClient,
    databaseId: string = "WorkItemManager",
  ) {
    const database = cosmosClient.database(databaseId);
    this.itemsContainer = database.container("Items");
    const countersContainer = database.container("ProjectCounter");

    this.counterService = new CosmosCounterService(countersContainer);
    this.isLocalEnvironment = useLocalCosmos;
  }

  /**
   * Create a new item with atomic display ID allocation
   */
  async create(data: CreateItemInput): Promise<Item> {
    const now = new Date();
    const itemId = uuidv7();

    const displayId = await this.counterService.allocateDisplayId(
      data.projectId,
    );

    const cosmosDoc: CosmosItemDocument = {
      id: itemId,
      organizationId: data.organizationId,
      displayId,
      projectId: data.projectId,
      automationId: data.automationId,
      clientId: data.clientId,
      data: data.data || {},
      assignedTo: data.assignedTo,
      assignedBy: data.assignedBy,
      locked: false,
      lockedBy: undefined,
      priority: data.priority || 0,
      lastUpdatedBy: data.assignedBy,
      status: {
        statusId: data.statusId,
        statusName: getWorkItemStatusName(data.statusId),
      },
      attempts: 0,
      nextReviewDate: data.nextReviewDate,
      deletedAt: data.deletedAt,
      createdAt: now,
      updatedAt: now,
      tags: [], // Initialize empty tags array
      documents: [], // Initialize empty documents array for consistency
    };

    // Create item with proper partition key for hierarchical partition keys
    const partitionKey = this.buildPartitionKey(
      itemId,
      data.organizationId,
      data.projectId,
    );
    const { resource: createdDoc } = await this.itemsContainer.items.create(
      cosmosDoc,
      partitionKey,
    );

    return this.mapToItemEntity(createdDoc!);
  }

  /**
   * Find item by ID
   */
  async findById(id: string, organizationId: string): Promise<Item | null> {
    try {
      if (organizationId) {
        // For hierarchical partition keys, we need to do a cross-partition query first
        // since we don't know the projectId
        const querySpec = {
          query:
            "SELECT * FROM c WHERE c.id = @id AND c.organizationId = @organizationId AND NOT IS_DEFINED(c.deletedAt)",
          parameters: [
            { name: "@id", value: id },
            { name: "@organizationId", value: organizationId },
          ],
        };

        const { resources: docs } = await this.itemsContainer.items
          .query(querySpec)
          .fetchAll();
        return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
      } else {
        // Cross-partition query when organizationId is not provided
        const querySpec = {
          query:
            "SELECT * FROM c WHERE c.id = @id AND NOT IS_DEFINED(c.deletedAt)",
          parameters: [{ name: "@id", value: id }],
        };

        const { resources: docs } = await this.itemsContainer.items
          .query(querySpec)
          .fetchAll();
        return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
      }
    } catch (error: any) {
      if (error.code === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Find item by project ID and display ID with organization filtering
   */
  async findByDisplayId(
    projectId: string,
    displayId: number,
    organizationId: string,
  ): Promise<Item | null> {
    const querySpec = {
      query:
        "SELECT * FROM c WHERE c.projectId = @projectId AND c.displayId = @displayId AND c.organizationId = @organizationId AND NOT IS_DEFINED(c.deletedAt)",
      parameters: [
        { name: "@projectId", value: projectId },
        { name: "@displayId", value: displayId },
        { name: "@organizationId", value: organizationId },
      ],
    };

    const { resources: docs } = await this.itemsContainer.items
      .query(querySpec)
      .fetchAll();
    return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
  }

  async findByAutomationId(
    automationId: string,
    organizationId: string,
  ): Promise<Item | null> {
    const querySpec = {
      query:
        "SELECT * FROM c WHERE c.automationId = @automationId AND c.organizationId = @organizationId AND NOT IS_DEFINED(c.deletedAt)",
      parameters: [
        { name: "@automationId", value: automationId },
        { name: "@organizationId", value: organizationId },
      ],
    };

    const { resources: docs } = await this.itemsContainer.items
      .query(querySpec)
      .fetchAll();
    return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
  }

  /**
   * Find all items with optional filtering and pagination
   */
  async findAll(filters?: ItemFilters): Promise<ItemPaginated> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 20;
    const offset = (page - 1) * limit;

    let whereClause = "WHERE NOT IS_DEFINED(c.deletedAt)";
    const parameters: Array<{ name: string; value: any }> = [];

    if (filters?.organizationId) {
      whereClause += " AND c.organizationId = @organizationId";
      parameters.push({
        name: "@organizationId",
        value: filters.organizationId,
      });
    }

    if (filters?.projectId) {
      whereClause += " AND c.projectId = @projectId";
      parameters.push({ name: "@projectId", value: filters.projectId });
    }

    if (filters?.statusId) {
      whereClause += " AND c.status.statusId = @statusId";
      parameters.push({ name: "@statusId", value: filters.statusId });
    }

    if (filters?.assignedTo) {
      whereClause += " AND c.assignedTo = @assignedTo";
      parameters.push({ name: "@assignedTo", value: filters.assignedTo });
    }

    if (filters?.locked !== undefined) {
      whereClause += " AND c.locked = @locked";
      parameters.push({ name: "@locked", value: filters.locked });
    }

    // Count query
    const countQuerySpec = {
      query: `SELECT VALUE COUNT(1) FROM c ${whereClause}`,
      parameters,
    };

    const { resources: countResult } = await this.itemsContainer.items
      .query(countQuerySpec)
      .fetchAll();
    const total =
      typeof countResult[0] === "object" && countResult[0]?.count !== undefined
        ? countResult[0].count
        : countResult[0] || 0;

    // Data query with pagination
    const dataQuerySpec = {
      query: `SELECT * FROM c ${whereClause} ORDER BY c.updatedAt DESC OFFSET @offset LIMIT @limit`,
      parameters: [
        ...parameters,
        { name: "@offset", value: offset },
        { name: "@limit", value: limit },
      ],
    };

    const { resources: docs } = await this.itemsContainer.items
      .query(dataQuerySpec)
      .fetchAll();

    return {
      items: docs.map((doc) => this.mapToItemEntity(doc)),
      total,
      page,
      limit,
      hasMore: offset + docs.length < total,
    };
  }

  /**
   * Find items by project ID
   */
  async findByProjectId(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated> {
    return this.findAll({
      ...filters,
      projectId,
    });
  }

  /**
   * Update an existing item with optimistic concurrency control
   */
  async update(
    id: string,
    data: UpdateItemInput,
    organizationId: string,
  ): Promise<Item> {
    try {
      // Get the item reference with proper partition key
      const itemRef = await this.getItemReference(id, organizationId);

      // Read current item with etag for optimistic concurrency
      const { resource: existingDoc, etag } = await itemRef.read();

      if (!existingDoc || existingDoc.deletedAt) {
        throw new Error(`Item with ID ${id} not found`);
      }

      const now = new Date();
      const updateData = {
        ...data,
        updatedAt: now,
      };

      // Remove undefined fields
      Object.keys(updateData).forEach((key) => {
        if (updateData[key as keyof UpdateItemInput] === undefined) {
          delete updateData[key as keyof UpdateItemInput];
        }
      });

      // Build patch operations with proper path handling
      const patchOperations = Object.entries(updateData).map(([key, value]) => {
        // Handle statusId specially since it's nested under status.statusId
        if (key === "statusId") {
          return {
            op: "replace" as const,
            path: "/status/statusId",
            value,
          };
        }

        // Handle statusName specially since it's nested under status.statusName
        if (key === "statusName") {
          return {
            op: "replace" as const,
            path: "/status/statusName",
            value,
          };
        }

        // Handle other fields normally
        return {
          op: "replace" as const,
          path: `/${key}`,
          value,
        };
      });

      // Perform atomic update with etag check
      const { resource: updatedDoc } = await itemRef.patch(
        {
          operations: patchOperations,
        } as any,
        {
          accessCondition: {
            type: "IfMatch",
            condition: etag,
          },
        },
      );

      return this.mapToItemEntity(updatedDoc!);
    } catch (error: any) {
      if (error.code === 412) {
        // Precondition failed - item was modified by another process
        throw new Error(
          `Item with ID ${id} was modified by another user. Please refresh and try again.`,
        );
      }
      if (error.code === 404) {
        throw new Error(`Item with ID ${id} not found`);
      }
      throw error;
    }
  }

  /**
   * Delete an item (soft delete) with optimistic concurrency control
   */
  async delete(id: string, organizationId: string): Promise<void> {
    log.info("REPOSITORY DELETE CALLED", { id, organizationId });

    // First check if item exists using our own findById method
    const existingItem = await this.findById(id, organizationId);
    if (!existingItem) {
      log.error("REPOSITORY ITEM NOT FOUND", { id });
      throw new Error(`Item with ID ${id} not found`);
    }

    log.info("REPOSITORY ITEM FOUND, PROCEEDING WITH SOFT DELETE");

    try {
      // Get the item reference with proper partition key
      const itemRef = await this.getItemReference(id, organizationId);

      // Read current item with etag for optimistic concurrency
      const { resource: existingDoc, etag } = await itemRef.read();

      if (!existingDoc || existingDoc.deletedAt) {
        throw new Error(`Item with ID ${id} not found`);
      }

      const now = new Date();
      log.info(`Attempting to patch item with soft delete`);

      // Perform atomic soft delete with etag check
      await itemRef.patch(
        {
          operations: [
            {
              op: "add",
              path: "/deletedAt",
              value: now,
            },
            {
              op: "replace",
              path: "/updatedAt",
              value: now,
            },
          ],
        } as any,
        {
          accessCondition: {
            type: "IfMatch",
            condition: etag,
          },
        },
      );

      log.info(`Successfully soft deleted item ${id}`);
    } catch (error: any) {
      log.error(`CosmosItemRepository.delete error:`, { error });
      log.error(`Error code: ${error.code}, Error message: ${error.message}`);

      if (error.code === 412) {
        // Precondition failed - item was modified by another process
        throw new Error(
          `Item with ID ${id} was modified by another user. Please refresh and try again.`,
        );
      }
      if (error.code === 404) {
        throw new Error(`Item with ID ${id} not found`);
      }
      throw error;
    }
  }

  /**
   * Assign an item to a user
   */
  async assignItem(
    id: string,
    assignedTo: string,
    assignedBy: string,
    organizationId: string,
  ): Promise<Item> {
    const existingItem = await this.findById(id, organizationId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    // Get the item reference with proper partition key
    const itemRef = await this.getItemReference(
      id,
      existingItem.organizationId,
      existingItem.projectId,
    );

    const { resource: updatedDoc } = await itemRef.patch({
      operations: [
        { op: "replace", path: "/assignedTo", value: assignedTo },
        { op: "replace", path: "/assignedBy", value: assignedBy },
        { op: "replace", path: "/updatedAt", value: now },
      ],
    } as any);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Lock an item
   */
  async lockItem(
    id: string,
    lockedBy: string,
    organizationId: string,
  ): Promise<Item> {
    const existingItem = await this.findById(id, organizationId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    // Get the item reference with proper partition key
    const itemRef = await this.getItemReference(
      id,
      existingItem.organizationId,
      existingItem.projectId,
    );

    const { resource: updatedDoc } = await itemRef.patch({
      operations: [
        { op: "replace", path: "/locked", value: true },
        { op: "replace", path: "/lockedBy", value: lockedBy },
        { op: "replace", path: "/updatedAt", value: now },
      ],
    } as any);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Unlock an item
   */
  async unlockItem(id: string, organizationId: string): Promise<Item> {
    const existingItem = await this.findById(id, organizationId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    // Get the item reference with proper partition key
    const itemRef = await this.getItemReference(
      id,
      existingItem.organizationId,
      existingItem.projectId,
    );

    const { resource: updatedDoc } = await itemRef.patch({
      operations: [
        { op: "replace", path: "/locked", value: false },
        { op: "replace", path: "/lockedBy", value: "" },
        { op: "replace", path: "/updatedAt", value: now },
      ],
    } as any);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Get repository capabilities based on environment
   */
  getCapabilities(): ItemRepositoryCapabilities {
    // Local environment (vnext:preview emulator) has limited capabilities but supports hierarchical partition keys
    if (this.isLocalEnvironment) {
      return {
        supportsAdvancedTagFiltering: false,
        supportsArrayContains: false,
        supportsSubqueries: false,
        supportsHierarchicalPartitionKeys: true, // vnext:preview now supports hierarchical partition keys
      };
    }

    // Deployed environment has full capabilities
    return {
      supportsAdvancedTagFiltering: true, // Re-enabled with corrected SQL syntax
      supportsArrayContains: true,
      supportsSubqueries: true,
      supportsHierarchicalPartitionKeys: true,
    };
  }

  /**
   * Build partition key for item operations
   * Uses hierarchical partition keys in both environments: [organizationId, projectId, id]
   * vnext:preview emulator now supports hierarchical partition keys
   */
  private buildPartitionKey(
    itemId: string,
    organizationId: string,
    projectId?: string,
  ): any {
    // Both local and deployed environments use hierarchical partition keys
    // Must match the container definition: ["/organizationId", "/projectId", "/id"]
    if (!projectId) {
      throw new Error("projectId is required for hierarchical partition keys");
    }
    return [organizationId, projectId, itemId];
  }

  /**
   * Get item reference with proper partition key
   * Uses hierarchical partition keys in both environments
   */
  private async getItemReference(
    itemId: string,
    organizationId: string,
    projectId?: string,
  ) {
    // Both environments use hierarchical partition keys
    if (!projectId) {
      // If projectId is not provided, we need to query to get it
      const item = await this.findById(itemId, organizationId);
      if (!item) {
        throw new Error(`Item with ID ${itemId} not found`);
      }
      projectId = item.projectId;
    }

    const partitionKey = this.buildPartitionKey(
      itemId,
      organizationId,
      projectId,
    );
    return this.itemsContainer.item(itemId, partitionKey);
  }

  /**
   * Find candidate items without tag filtering
   * Used by domain service when repository doesn't support advanced filtering
   */
  async findCandidateItems(
    filters: Omit<NextItemFilters, "tagsInclude" | "tagsExclude">,
  ): Promise<Item[]> {
    const statusConditions = filters.statusIds
      .map((_, index) => `c.status.statusId = @statusId${index}`)
      .join(" OR ");

    let query = `
      SELECT * FROM c 
      WHERE c.organizationId = @organizationId 
      AND c.projectId = @projectId
      AND c.locked = false
      AND (${statusConditions})
      AND NOT IS_DEFINED(c.deletedAt)
    `;

    const parameters: any[] = [
      { name: "@organizationId", value: filters.organizationId },
      { name: "@projectId", value: filters.projectId },
    ];

    // Add individual status parameters
    filters.statusIds.forEach((statusId, index) => {
      parameters.push({ name: `@statusId${index}`, value: statusId });
    });

    // Add clientId filter if provided
    if (filters.clientId) {
      query += ` AND c.clientId = @clientId`;
      parameters.push({ name: "@clientId", value: filters.clientId });
    }

    // Add specific item ID filter if provided
    if (filters.itemId) {
      query += ` AND c.id = @itemId`;
      parameters.push({ name: "@itemId", value: filters.itemId });
    }

    const { resources: docs } = await this.itemsContainer.items
      .query({ query, parameters })
      .fetchAll();

    return (docs || []).map((doc) => this.mapToItemEntity(doc));
  }

  /**
   * Find the next available item based on queue criteria with atomic locking
   * This implements atomic find-and-lock to prevent race conditions
   */
  async findNextItem(filters: NextItemFilters): Promise<Item | null> {
    // This method should only be called when repository supports advanced filtering
    const capabilities = this.getCapabilities();
    if (!capabilities.supportsAdvancedTagFiltering) {
      throw new Error(
        "Repository doesn't support advanced tag filtering. Use findCandidateItems instead.",
      );
    }

    return this.findNextItemDeployed(filters);
  }

  /**
   * Deployed environment implementation - uses database-level filtering
   * Uses full Cosmos DB SQL capabilities
   */
  private async findNextItemDeployed(
    filters: NextItemFilters,
  ): Promise<Item | null> {
    try {
      const now = new Date();
      const maxRetries = 3;
      let retryCount = 0;

      while (retryCount < maxRetries) {
        // If a specific item ID is provided, return that item if it matches criteria
        if (filters.itemId) {
          const item = await this.findById(
            filters.itemId,
            filters.organizationId,
          );
          if (item && this.isItemAvailableForNext(item, filters, now)) {
            // Try to atomically lock this specific item
            const lockedItem = await this.atomicLockItem(
              item.id,
              filters.organizationId,
              filters.lastUpdatedBy,
            );
            return lockedItem;
          }
          return null;
        }

        // Build the base query for available items using full SQL capabilities
        // Build status conditions manually since ARRAY_CONTAINS doesn't work with parameters as first argument
        const statusConditions = filters.statusIds
          .map((_, index) => `c.status.statusId = @statusId${index}`)
          .join(" OR ");

        let query = `
          SELECT * FROM c 
          WHERE c.organizationId = @organizationId 
          AND c.projectId = @projectId
          AND c.locked = false
          AND (${statusConditions})
          AND NOT IS_DEFINED(c.deletedAt)
          AND (NOT IS_DEFINED(c.nextReviewDate) OR c.nextReviewDate <= @now)
        `;

        const parameters: any[] = [
          { name: "@organizationId", value: filters.organizationId },
          { name: "@projectId", value: filters.projectId },
          { name: "@now", value: now.toISOString() },
        ];

        // Add individual status parameters
        filters.statusIds.forEach((statusId, index) => {
          parameters.push({ name: `@statusId${index}`, value: statusId });
        });

        // Add clientId filter if provided
        if (filters.clientId) {
          query += ` AND c.clientId = @clientId`;
          parameters.push({ name: "@clientId", value: filters.clientId });
        }

        // Add tag filters using proper SQL subqueries
        const tagFilters = this.buildTagFiltersForDeployed(filters);
        if (tagFilters.query) {
          query += tagFilters.query;
          parameters.push(...tagFilters.parameters);
        }

        log.debug("Next item query (deployed):", { query, parameters });

        // Execute the query to get matching items
        const { resources: docs } = await this.itemsContainer.items
          .query({ query, parameters })
          .fetchAll();

        if (!docs || docs.length === 0) {
          log.debug("No items found matching criteria");
          return null;
        }

        log.debug(
          `Found ${docs.length} items matching criteria, sorting by priority and creation date`,
        );

        // Convert to domain entities and use domain sorting logic
        const items = docs.map((doc) => this.mapToItemEntity(doc));
        const sortedItems = TagFilteringService.sortItemsByPriority(items);

        // Try to atomically lock the highest priority item
        for (const item of sortedItems) {
          try {
            const lockedItem = await this.atomicLockItem(
              item.id,
              filters.organizationId,
              filters.lastUpdatedBy,
            );
            if (lockedItem) {
              log.debug(`Successfully locked item ${item.id}`);
              return lockedItem;
            }
          } catch (error: any) {
            if (error.code === 412) {
              log.debug(
                `Item ${item.id} was already locked by another process`,
              );
              continue;
            }
            throw error;
          }
        }

        retryCount++;
        if (retryCount < maxRetries) {
          log.debug(
            `Retry ${retryCount}/${maxRetries} - all items were locked`,
          );
          await new Promise((resolve) => setTimeout(resolve, 100 * retryCount));
        }
      }

      log.debug("No available items found after retries");
      return null;
    } catch (error: any) {
      log.error("Error in findNextItemDeployed:", { error, filters });
      throw error;
    }
  }

  async atomicLockItem(
    itemId: string,
    organizationId: string,
    lockedBy?: string,
  ): Promise<Item | null> {
    try {
      // Get the item reference with proper partition key
      const itemRef = await this.getItemReference(itemId, organizationId);

      // Read the current item with etag for optimistic concurrency
      const { resource: currentDoc, etag } = await itemRef.read();

      if (!currentDoc || currentDoc.deletedAt) {
        return null;
      }

      // Check if item is still available for locking
      if (currentDoc.locked) {
        throw new Error("Item is already locked");
      }

      const now = new Date();

      // Attempt atomic update with etag check - lock AND update status to IN_PROGRESS
      const { resource: updatedDoc } = await itemRef.replace(
        {
          ...currentDoc,
          locked: true,
          lockedBy: lockedBy || SYSTEM_USER_ID,
          statusId: 2, // IN_PROGRESS
          status: {
            statusId: 2,
            statusName: "IN_PROGRESS",
          },
          lastUpdatedBy: lockedBy || SYSTEM_USER_ID,
          updatedAt: now,
        },
        {
          accessCondition: {
            type: "IfMatch",
            condition: etag,
          },
        },
      );

      return this.mapToItemEntity(updatedDoc!);
    } catch (error: any) {
      if (error.code === 412) {
        // Precondition failed - item was modified by another process
        throw new Error("Item was modified by another process");
      }
      throw error;
    }
  }

  private isItemAvailableForNext(
    item: Item,
    filters: NextItemFilters,
    now: Date,
  ): boolean {
    // Check basic criteria
    if (item.locked || !filters.statusIds.includes(item.statusId)) {
      return false;
    }

    // Check nextReviewDate
    if (item.nextReviewDate && item.nextReviewDate > now) {
      return false;
    }

    // Check clientId if specified
    if (filters.clientId && item.clientId !== filters.clientId) {
      return false;
    }

    // Check tag filters
    return this.matchesTagFilters(item, filters);
  }

  /**
   * Check if an item matches the tag include/exclude filters
   * This works with the tags array in the Item entity
   */
  private matchesTagFilters(item: Item, filters: NextItemFilters): boolean {
    const itemTagValues = item.tags.map((tag) => tag.value.toLowerCase());

    // Check include filters - item must have ALL specified tags
    if (filters.tagsInclude && filters.tagsInclude.length > 0) {
      const hasAllIncludeTags = filters.tagsInclude.every((filterTag) => {
        const normalizedFilterTag = filterTag.toLowerCase();

        if (filterTag.startsWith("*") && filterTag.endsWith("*")) {
          // Contains pattern: *automation* -> automation
          const containsValue = normalizedFilterTag.slice(1, -1);
          return itemTagValues.some((tagValue) =>
            tagValue.includes(containsValue),
          );
        } else if (filterTag.startsWith("*")) {
          // Ends with pattern: *ready -> ready
          const endsWithValue = normalizedFilterTag.slice(1);
          return itemTagValues.some((tagValue) =>
            tagValue.endsWith(endsWithValue),
          );
        } else if (filterTag.endsWith("*")) {
          // Starts with pattern: client* -> client
          const startsWithValue = normalizedFilterTag.slice(0, -1);
          return itemTagValues.some((tagValue) =>
            tagValue.startsWith(startsWithValue),
          );
        } else {
          // Exact match
          return itemTagValues.includes(normalizedFilterTag);
        }
      });

      if (!hasAllIncludeTags) {
        return false;
      }
    }

    // Check exclude filters - item must NOT have ANY specified tags
    if (filters.tagsExclude && filters.tagsExclude.length > 0) {
      const hasAnyExcludeTag = filters.tagsExclude.some((filterTag) => {
        const normalizedFilterTag = filterTag.toLowerCase();

        if (filterTag.startsWith("*") && filterTag.endsWith("*")) {
          // Contains pattern: *automation* -> automation
          const containsValue = normalizedFilterTag.slice(1, -1);
          return itemTagValues.some((tagValue) =>
            tagValue.includes(containsValue),
          );
        } else if (filterTag.startsWith("*")) {
          // Ends with pattern: *ready -> ready
          const endsWithValue = normalizedFilterTag.slice(1);
          return itemTagValues.some((tagValue) =>
            tagValue.endsWith(endsWithValue),
          );
        } else if (filterTag.endsWith("*")) {
          // Starts with pattern: client* -> client
          const startsWithValue = normalizedFilterTag.slice(0, -1);
          return itemTagValues.some((tagValue) =>
            tagValue.startsWith(startsWithValue),
          );
        } else {
          // Exact match
          return itemTagValues.includes(normalizedFilterTag);
        }
      });

      if (hasAnyExcludeTag) {
        return false;
      }
    }

    return true;
  }

  /**
   * Build tag filters for deployed environment using JOIN approach
   * Since EXISTS seems problematic, we'll use JOIN with the tags array
   */
  private buildTagFiltersForDeployed(filters: NextItemFilters): {
    query: string;
    parameters: any[];
    joinQuery: string;
  } {
    let tagQuery = "";
    let joinQuery = "";
    const tagParameters: any[] = [];

    // If no tag filters, return empty
    if (!filters.tagsInclude?.length && !filters.tagsExclude?.length) {
      return { query: tagQuery, parameters: tagParameters, joinQuery };
    }

    // For now, let's just handle exact matches without wildcards to get it working
    // We can add wildcard support later once the basic approach works

    // Build include filters using ARRAY_CONTAINS for exact matches and fall back to application filtering for wildcards
    if (filters.tagsInclude && filters.tagsInclude.length > 0) {
      const exactMatches: string[] = [];
      let hasWildcards = false;

      filters.tagsInclude.forEach((tag, index) => {
        const paramName = `@includeTag${index}`;

        if (!tag.includes("*")) {
          // Exact match - use ARRAY_CONTAINS
          tagParameters.push({ name: paramName, value: tag.toLowerCase() });
          exactMatches.push(
            `ARRAY_CONTAINS(c.tags, {'value': ${paramName}}, true)`,
          );
        } else {
          // Wildcard pattern - we'll need to fall back to application filtering
          hasWildcards = true;
        }
      });

      if (exactMatches.length > 0) {
        tagQuery += ` AND (${exactMatches.join(" AND ")})`;
      }

      // If we have wildcards, we need to use application-level filtering
      if (hasWildcards) {
        // Return empty to fall back to application filtering
        return { query: "", parameters: [], joinQuery: "" };
      }
    }

    // Build exclude filters using NOT ARRAY_CONTAINS for exact matches
    if (filters.tagsExclude && filters.tagsExclude.length > 0) {
      const exactExcludes: string[] = [];
      let hasWildcardExcludes = false;

      filters.tagsExclude.forEach((tag, index) => {
        const paramName = `@excludeTag${index}`;

        if (!tag.includes("*")) {
          // Exact match - use NOT ARRAY_CONTAINS
          tagParameters.push({ name: paramName, value: tag.toLowerCase() });
          exactExcludes.push(
            `NOT ARRAY_CONTAINS(c.tags, {'value': ${paramName}}, true)`,
          );
        } else {
          // Wildcard pattern - we'll need to fall back to application filtering
          hasWildcardExcludes = true;
        }
      });

      if (exactExcludes.length > 0) {
        tagQuery += ` AND (${exactExcludes.join(" AND ")})`;
      }

      // If we have wildcards, we need to use application-level filtering
      if (hasWildcardExcludes) {
        // Return empty to fall back to application filtering
        return { query: "", parameters: [], joinQuery: "" };
      }
    }

    return { query: tagQuery, parameters: tagParameters, joinQuery };
  }

  /**
   * Map Cosmos DB document to domain Item entity
   */
  private mapToItemEntity(cosmosDoc: CosmosItemDocument): Item {
    return {
      id: cosmosDoc.id,
      organizationId: cosmosDoc.organizationId,
      displayId: cosmosDoc.displayId,
      projectId: cosmosDoc.projectId,
      automationId: cosmosDoc.automationId || "",
      clientId: cosmosDoc.clientId || "",
      data: cosmosDoc.data,
      assignedTo: cosmosDoc.assignedTo || "",
      assignedBy: cosmosDoc.assignedBy || "",
      locked: cosmosDoc.locked,
      lockedBy: cosmosDoc.lockedBy || "",
      priority: cosmosDoc.priority,
      lastUpdatedBy: cosmosDoc.lastUpdatedBy || "",
      statusId: cosmosDoc.status.statusId,
      statusName:
        cosmosDoc.status.statusName ||
        getWorkItemStatusName(cosmosDoc.status.statusId),
      attempts: cosmosDoc.attempts,
      nextReviewDate: cosmosDoc.nextReviewDate
        ? new Date(cosmosDoc.nextReviewDate)
        : undefined,
      createdAt: new Date(cosmosDoc.createdAt),
      updatedAt: new Date(cosmosDoc.updatedAt),
      deletedAt: cosmosDoc.deletedAt
        ? new Date(cosmosDoc.deletedAt)
        : undefined,
      tags: (cosmosDoc.tags || []).map((tag) => ({
        id: tag.id,
        value: tag.value,
        createdAt: new Date(tag.createdAt),
        updatedAt: new Date(tag.updatedAt),
      })),
    };
  }
}
