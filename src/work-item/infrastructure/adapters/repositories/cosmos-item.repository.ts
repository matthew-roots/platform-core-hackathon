import { CosmosClient, Container } from "@azure/cosmos";
import { v4 as uuidv4 } from "uuid";
import {
  Item,
  CreateItemInput,
  UpdateItemInput,
  EmbeddedTag,
} from "../../../domain/entities/item.entity";
import {
  ItemRepository,
  ItemFilters,
  ItemPaginated,
  NextItemFilters,
} from "../../../domain/ports/repositories/item.repository";
import { IsUUID } from "../../../../_shared/validations";
import { getWorkItemStatusName } from "../../../../_shared/constants";
import log from "encore.dev/log";
/**
 * Cosmos DB document structure for items
 * Based on the NoSQL design from initCosmos.ts with embedded project info
 */
interface CosmosItemDocument {
  id: string & IsUUID;
  tenantId: string & IsUUID;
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
  private countersContainer: Container;

  constructor(
    cosmosClient: CosmosClient,
    databaseId: string = "WorkItemManager",
  ) {
    const database = cosmosClient.database(databaseId);
    this.itemsContainer = database.container("Items");
    this.countersContainer = database.container("ProjectCounter");
  }

  /**
   * Create a new item with atomic display ID allocation
   */
  async create(data: CreateItemInput): Promise<Item> {
    const now = new Date();
    const itemId = uuidv4();

    // Allocate display ID using stored procedure
    const { resource: displayIdResult } = await this.countersContainer.scripts
      .storedProcedure("allocateDisplayId")
      .execute(data.projectId, [data.projectId]);

    const displayId = displayIdResult?.displayId;

    const cosmosDoc: CosmosItemDocument = {
      id: itemId,
      tenantId: data.tenantId,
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

    const { resource: createdDoc } = await this.itemsContainer.items.create(
      cosmosDoc,
    );

    return this.mapToItemEntity(createdDoc!);
  }

  /*!*
   * Find item by ID
   */
  async findById(id: string, tenantId: string): Promise<Item | null> {
    try {
      if (tenantId) {
        // Direct lookup with partition key for optimal performance
        const { resource: doc } = await this.itemsContainer
          .item(id, tenantId)
          .read();
        return doc && !doc.deletedAt ? this.mapToItemEntity(doc) : null;
      } else {
        // Cross-partition query when tenantId is not provided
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
   * Find item by project ID and display ID with tenant filtering
   */
  async findByDisplayId(
    projectId: string,
    displayId: number,
    tenantId: string,
  ): Promise<Item | null> {
    const querySpec = {
      query:
        "SELECT * FROM c WHERE c.projectId = @projectId AND c.displayId = @displayId AND c.tenantId = @tenantId AND NOT IS_DEFINED(c.deletedAt)",
      parameters: [
        { name: "@projectId", value: projectId },
        { name: "@displayId", value: displayId },
        { name: "@tenantId", value: tenantId },
      ],
    };

    const { resources: docs } = await this.itemsContainer.items
      .query(querySpec)
      .fetchAll();
    return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
  }

  async findByAutomationId(
    automationId: string,
    tenantId: string,
  ): Promise<Item | null> {
    const querySpec = {
      query:
        "SELECT * FROM c WHERE c.automationId = @automationId AND c.tenantId = @tenantId AND NOT IS_DEFINED(c.deletedAt)",
      parameters: [
        { name: "@automationId", value: automationId },
        { name: "@tenantId", value: tenantId },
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

    if (filters?.tenantId) {
      whereClause += " AND c.tenantId = @tenantId";
      parameters.push({ name: "@tenantId", value: filters.tenantId });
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
    const total = countResult[0] || 0;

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
    tenantId: string,
  ): Promise<Item> {
    try {
      // Read current item with etag for optimistic concurrency
      const { resource: existingDoc, etag } = await this.itemsContainer
        .item(id, tenantId)
        .read();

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
      const { resource: updatedDoc } = await this.itemsContainer
        .item(id, tenantId)
        .patch(patchOperations, {
          accessCondition: {
            type: "IfMatch",
            condition: etag,
          },
        });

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
  async delete(id: string, tenantId: string): Promise<void> {
    log.info("REPOSITORY DELETE CALLED", { id, tenantId });

    // First check if item exists using our own findById method
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      log.error("REPOSITORY ITEM NOT FOUND", { id });
      throw new Error(`Item with ID ${id} not found`);
    }

    log.info("REPOSITORY ITEM FOUND, PROCEEDING WITH SOFT DELETE");

    try {
      // Read current item with etag for optimistic concurrency
      const { resource: existingDoc, etag } = await this.itemsContainer
        .item(id, tenantId)
        .read();

      if (!existingDoc || existingDoc.deletedAt) {
        throw new Error(`Item with ID ${id} not found`);
      }

      const now = new Date();
      log.info(`Attempting to patch item with soft delete`);

      // Perform atomic soft delete with etag check
      await this.itemsContainer.item(id, tenantId).patch(
        [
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
    tenantId: string,
  ): Promise<Item> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    const { resource: updatedDoc } = await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch([
        { op: "replace", path: "/assignedTo", value: assignedTo },
        { op: "replace", path: "/assignedBy", value: assignedBy },
        { op: "replace", path: "/updatedAt", value: now },
      ]);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Lock an item
   */
  async lockItem(
    id: string,
    lockedBy: string,
    tenantId: string,
  ): Promise<Item> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    const { resource: updatedDoc } = await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch([
        { op: "replace", path: "/locked", value: true },
        { op: "replace", path: "/lockedBy", value: lockedBy },
        { op: "replace", path: "/updatedAt", value: now },
      ]);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Unlock an item
   */
  async unlockItem(id: string, tenantId: string): Promise<Item> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    const { resource: updatedDoc } = await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch([
        { op: "replace", path: "/locked", value: false },
        { op: "replace", path: "/lockedBy", value: "" },
        { op: "replace", path: "/updatedAt", value: now },
      ]);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Find the next available item based on queue criteria with atomic locking
   * This implements atomic find-and-lock to prevent race conditions
   */
  async findNextItem(filters: NextItemFilters): Promise<Item | null> {
    try {
      const now = new Date();
      const maxRetries = 3;
      let retryCount = 0;

      while (retryCount < maxRetries) {
        // If a specific item ID is provided, return that item if it matches criteria
        if (filters.itemId) {
          const item = await this.findById(filters.itemId, filters.tenantId);
          if (item && this.isItemAvailableForNext(item, filters, now)) {
            // Try to atomically lock this specific item
            const lockedItem = await this.atomicLockItem(
              item.id,
              filters.tenantId,
              filters.lastUpdatedBy,
            );
            return lockedItem;
          }
          return null;
        }

        // Build the base query for available items
        let query = `
          SELECT * FROM c 
          WHERE c.tenantId = @tenantId 
          AND c.projectId = @projectId
          AND c.locked = false
          AND ARRAY_CONTAINS(@statusIds, c.status.statusId)
          AND (NOT IS_DEFINED(c.deletedAt))
          AND (NOT IS_DEFINED(c.nextReviewDate) OR c.nextReviewDate <= @now)
        `;

        const parameters = [
          { name: "@tenantId", value: filters.tenantId },
          { name: "@projectId", value: filters.projectId },
          { name: "@statusIds", value: filters.statusIds },
          { name: "@now", value: now.toISOString() },
        ];

        // Add clientId filter if provided
        if (filters.clientId) {
          query += ` AND c.clientId = @clientId`;
          parameters.push({ name: "@clientId", value: filters.clientId });
        }

        // Add tag filters
        const tagFilters = this.buildTagFilters(filters);
        if (tagFilters.query) {
          query += tagFilters.query;
          parameters.push(...tagFilters.parameters);
        }

        log.debug("Next item query:", { query, parameters });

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

        // Sort in memory: priority ASC (lower number = higher priority), then by createdAt ASC
        const sortedDocs = docs.sort((a, b) => {
          if (a.priority !== b.priority) {
            return a.priority - b.priority;
          }
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        });

        // Try to atomically lock the highest priority item
        for (const doc of sortedDocs) {
          try {
            const lockedItem = await this.atomicLockItem(
              doc.id,
              filters.tenantId,
              filters.lastUpdatedBy,
            );
            if (lockedItem) {
              log.debug(`Successfully locked item ${doc.id}`);
              return lockedItem;
            }
          } catch (error: any) {
            // Item was already locked by another process, try the next one
            log.debug(`Failed to lock item ${doc.id}: ${error.message}`);
            continue;
          }
        }

        // All items were locked by other processes, retry with a small delay
        retryCount++;
        if (retryCount < maxRetries) {
          log.debug(`All items locked, retrying (${retryCount}/${maxRetries})`);
          await new Promise((resolve) => setTimeout(resolve, 100 * retryCount)); // Exponential backoff
        }
      }

      log.debug("No items available after retries");
      return null;
    } catch (error) {
      log.error("Error finding next item:", { error });
      throw error;
    }
  }

  private async atomicLockItem(
    itemId: string,
    tenantId: string,
    lockedBy?: string,
  ): Promise<Item | null> {
    try {
      // Read the current item with etag for optimistic concurrency
      const { resource: currentDoc, etag } = await this.itemsContainer
        .item(itemId, tenantId)
        .read();

      if (!currentDoc || currentDoc.deletedAt) {
        return null;
      }

      // Check if item is still available for locking
      if (currentDoc.locked) {
        throw new Error("Item is already locked");
      }

      const now = new Date();

      // Attempt atomic update with etag check - lock AND update status to IN_PROGRESS
      const { resource: updatedDoc } = await this.itemsContainer
        .item(itemId, tenantId)
        .replace(
          {
            ...currentDoc,
            locked: true,
            lockedBy: lockedBy || "system",
            statusId: 2, // IN_PROGRESS
            status: {
              statusId: 2,
              statusName: "IN_PROGRESS",
            },
            lastUpdatedBy: lockedBy || "system",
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
   * Check if an item has the required tags and doesn't have excluded tags
   * This is used at the Cosmos query level with the embedded tags
   */
  private buildTagFilters(filters: NextItemFilters): {
    query: string;
    parameters: any[];
  } {
    let tagQuery = "";
    const tagParameters: any[] = [];

    // If no tag filters, return empty
    if (!filters.tagsInclude?.length && !filters.tagsExclude?.length) {
      return { query: tagQuery, parameters: tagParameters };
    }

    // Build include filters - item must have ALL specified tags
    if (filters.tagsInclude && filters.tagsInclude.length > 0) {
      const includeConditions = filters.tagsInclude.map((tag, index) => {
        const paramName = `@includeTag${index}`;

        // Check for wildcard patterns and extract the actual value
        if (tag.startsWith("*") && tag.endsWith("*")) {
          // Contains pattern: *automation* -> automation
          const containsValue = tag.slice(1, -1);
          tagParameters.push({
            name: paramName,
            value: containsValue.toLowerCase(),
          });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE CONTAINS(LOWER(t["value"]), @includeTag${index}))`;
        } else if (tag.startsWith("*")) {
          // Ends with pattern: *ready -> ready
          const endsWithValue = tag.slice(1);
          tagParameters.push({
            name: paramName,
            value: endsWithValue.toLowerCase(),
          });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE ENDSWITH(LOWER(t["value"]), @includeTag${index}))`;
        } else if (tag.endsWith("*")) {
          // Starts with pattern: client* -> client
          const startsWithValue = tag.slice(0, -1);
          tagParameters.push({
            name: paramName,
            value: startsWithValue.toLowerCase(),
          });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE STARTSWITH(LOWER(t["value"]), @includeTag${index}))`;
        } else {
          // Exact match
          tagParameters.push({ name: paramName, value: tag.toLowerCase() });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE LOWER(t["value"]) = @includeTag${index})`;
        }
      });

      tagQuery += ` AND (${includeConditions.join(" AND ")})`;
    }

    // Build exclude filters - item must NOT have ANY specified tags
    if (filters.tagsExclude && filters.tagsExclude.length > 0) {
      const excludeConditions = filters.tagsExclude.map((tag, index) => {
        const paramName = `@excludeTag${index}`;

        // Check for wildcard patterns and extract the actual value
        if (tag.startsWith("*") && tag.endsWith("*")) {
          // Contains pattern: *automation* -> automation
          const containsValue = tag.slice(1, -1);
          tagParameters.push({
            name: paramName,
            value: containsValue.toLowerCase(),
          });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE CONTAINS(LOWER(t["value"]), @excludeTag${index}))`;
        } else if (tag.startsWith("*")) {
          // Ends with pattern: *ready -> ready
          const endsWithValue = tag.slice(1);
          tagParameters.push({
            name: paramName,
            value: endsWithValue.toLowerCase(),
          });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE ENDSWITH(LOWER(t["value"]), @excludeTag${index}))`;
        } else if (tag.endsWith("*")) {
          // Starts with pattern: client* -> client
          const startsWithValue = tag.slice(0, -1);
          tagParameters.push({
            name: paramName,
            value: startsWithValue.toLowerCase(),
          });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE STARTSWITH(LOWER(t["value"]), @excludeTag${index}))`;
        } else {
          // Exact match
          tagParameters.push({ name: paramName, value: tag.toLowerCase() });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE LOWER(t["value"]) = @excludeTag${index})`;
        }
      });

      tagQuery += ` AND (${excludeConditions.join(" AND ")})`;
    }

    return { query: tagQuery, parameters: tagParameters };
  }

  /**
   * Map Cosmos DB document to domain Item entity
   */
  private mapToItemEntity(cosmosDoc: CosmosItemDocument): Item {
    return {
      id: cosmosDoc.id,
      tenantId: cosmosDoc.tenantId,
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
      nextReviewDate: cosmosDoc.nextReviewDate,
      createdAt: cosmosDoc.createdAt,
      updatedAt: cosmosDoc.updatedAt,
      deletedAt: cosmosDoc.deletedAt,
      tags: (cosmosDoc.tags || []).map((tag) => ({
        id: tag.id,
        value: tag.value,
        createdAt: new Date(tag.createdAt),
        updatedAt: new Date(tag.updatedAt),
      })),
    };
  }
}
