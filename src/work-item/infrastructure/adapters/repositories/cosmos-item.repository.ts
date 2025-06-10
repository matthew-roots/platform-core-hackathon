import { CosmosClient, Container } from '@azure/cosmos';
import { v4 as uuidv4 } from 'uuid';
import { Item, CreateItemInput, UpdateItemInput } from "../../../domain/entities/item.entity";
import { ItemRepository, ItemFilters, ItemPaginated, NextItemFilters } from "../../../domain/ports/repositories/item.repository";
import { IsUUID } from "../../../../_shared/validations";
import { getWorkItemStatusName } from "../../../../_shared/constants";
/**
 * Cosmos DB document structure for items
 * Based on the NoSQL design from initCosmos.ts with embedded project info
 */
interface CosmosItemDocument {
  id: string & IsUUID
  tenantId: string & IsUUID;
  displayId?: number;
  projectId: string & IsUUID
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
    databaseId: string = 'WorkItemManager'
  ) {
    const database = cosmosClient.database(databaseId);
    this.itemsContainer = database.container('Items');
    this.countersContainer = database.container('ProjectCounter');
  }

  /**
   * Create a new item with atomic display ID allocation
   */
  async create(data: CreateItemInput): Promise<Item> {
    const now = new Date();
    const itemId = uuidv4();

    // Allocate display ID using stored procedure
    const { resource: displayIdResult } = await this.countersContainer.scripts
      .storedProcedure('allocateDisplayId')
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
    };

    const { resource: createdDoc } = await this.itemsContainer.items.create(cosmosDoc);
    
    return this.mapToItemEntity(createdDoc!);
  }

  /*!*
   * Find item by ID
   */
  async findById(id: string, tenantId: string): Promise<Item | null> {
    try {
      if (tenantId) {
        // Direct lookup with partition key for optimal performance
        const { resource: doc } = await this.itemsContainer.item(id, tenantId).read();
        return doc && !doc.deletedAt ? this.mapToItemEntity(doc) : null;
      } else {
        // Cross-partition query when tenantId is not provided
        const querySpec = {
          query: 'SELECT * FROM c WHERE c.id = @id AND NOT IS_DEFINED(c.deletedAt)',
          parameters: [{ name: '@id', value: id }]
        };

        const { resources: docs } = await this.itemsContainer.items.query(querySpec).fetchAll();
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
   * Find item by project ID and display ID
   */
  async findByDisplayId(projectId: string, displayId: number): Promise<Item | null> {
    const querySpec = {
      query: 'SELECT * FROM c WHERE c.projectId = @projectId AND c.displayId = @displayId AND NOT IS_DEFINED(c.deletedAt)',
      parameters: [
        { name: '@projectId', value: projectId },
        { name: '@displayId', value: displayId }
      ]
    };

    const { resources: docs } = await this.itemsContainer.items.query(querySpec).fetchAll();
    return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
  }


  async findByAutomationId(projectId: string, automationId: string): Promise<Item | null> {
    const querySpec = {
      query: 'SELECT * FROM c WHERE c.projectId = @projectId AND c.automationId = @automationId AND NOT IS_DEFINED(c.deletedAt)',
      parameters: [
        { name: '@projectId', value: projectId },
        { name: '@automationId', value: automationId }
      ]
    };

    const { resources: docs } = await this.itemsContainer.items.query(querySpec).fetchAll();
    return docs.length > 0 ? this.mapToItemEntity(docs[0]) : null;
  }

  /**
   * Find all items with optional filtering and pagination
   */
  async findAll(filters?: ItemFilters): Promise<ItemPaginated> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 20;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE NOT IS_DEFINED(c.deletedAt)';
    const parameters: Array<{ name: string; value: any }> = [];

    if (filters?.tenantId) {
      whereClause += ' AND c.tenantId = @tenantId';
      parameters.push({ name: '@tenantId', value: filters.tenantId });
    }

    if (filters?.projectId) {
      whereClause += ' AND c.projectId = @projectId';
      parameters.push({ name: '@projectId', value: filters.projectId });
    }

    if (filters?.statusId) {
      whereClause += ' AND c.status.statusId = @statusId';
      parameters.push({ name: '@statusId', value: filters.statusId });
    }

    if (filters?.assignedTo) {
      whereClause += ' AND c.assignedTo = @assignedTo';
      parameters.push({ name: '@assignedTo', value: filters.assignedTo });
    }

    if (filters?.locked !== undefined) {
      whereClause += ' AND c.locked = @locked';
      parameters.push({ name: '@locked', value: filters.locked });
    }

    // Count query
    const countQuerySpec = {
      query: `SELECT VALUE COUNT(1) FROM c ${whereClause}`,
      parameters
    };

    const { resources: countResult } = await this.itemsContainer.items.query(countQuerySpec).fetchAll();
    const total = countResult[0] || 0;

    // Data query with pagination
    const dataQuerySpec = {
      query: `SELECT * FROM c ${whereClause} ORDER BY c.updatedAt DESC OFFSET @offset LIMIT @limit`,
      parameters: [
        ...parameters,
        { name: '@offset', value: offset },
        { name: '@limit', value: limit }
      ]
    };

    const { resources: docs } = await this.itemsContainer.items.query(dataQuerySpec).fetchAll();

    return {
      items: docs.map(doc => this.mapToItemEntity(doc)),
      total,
      page,
      limit,
      hasMore: offset + docs.length < total
    };
  }

  /**
   * Find items by project ID
   */
  async findByProjectId(projectId: string, filters?: ItemFilters): Promise<ItemPaginated> {
    return this.findAll({
      ...filters,
      projectId
    });
  }

  /**
   * Update an existing item
   */
  async update(id: string, data: UpdateItemInput, tenantId: string): Promise<Item> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();
    const updateData = {
      ...data,
      updatedAt: now
    };

    // Remove undefined fields
    Object.keys(updateData).forEach(key => {
      if (updateData[key as keyof UpdateItemInput] === undefined) {
        delete updateData[key as keyof UpdateItemInput];
      }
    });

    // Build patch operations with proper path handling
    const patchOperations = Object.entries(updateData).map(([key, value]) => {
      // Handle statusId specially since it's nested under status.statusId
      if (key === 'statusId') {
        return {
          op: 'replace' as const,
          path: '/status/statusId',
          value
        };
      }
      
      // Handle statusName specially since it's nested under status.statusName
      if (key === 'statusName') {
        return {
          op: 'replace' as const,
          path: '/status/statusName',
          value
        };
      }
      
      // Handle other fields normally
      return {
        op: 'replace' as const,
        path: `/${key}`,
        value
      };
    });

    const { resource: updatedDoc } = await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch(patchOperations);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Delete an item (soft delete)
   */
  async delete(id: string, tenantId: string): Promise<void> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch([
        {
          op: 'replace',
          path: '/deletedAt',
          value: now
        }
      ]);
  }

  /**
   * Assign an item to a user
   */
  async assignItem(id: string, assignedTo: string, assignedBy: string, tenantId: string): Promise<Item> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    const { resource: updatedDoc } = await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch([
        { op: 'replace', path: '/assignedTo', value: assignedTo },
        { op: 'replace', path: '/assignedBy', value: assignedBy },
        { op: 'replace', path: '/updatedAt', value: now }
      ]);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Lock an item
   */
  async lockItem(id: string, lockedBy: string, tenantId: string): Promise<Item> {
    const existingItem = await this.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const now = new Date();

    const { resource: updatedDoc } = await this.itemsContainer
      .item(id, existingItem.tenantId)
      .patch([
        { op: 'replace', path: '/locked', value: true },
        { op: 'replace', path: '/lockedBy', value: lockedBy },
        { op: 'replace', path: '/updatedAt', value: now }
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
        { op: 'replace', path: '/locked', value: false },
        { op: 'replace', path: '/lockedBy', value: '' },
        { op: 'replace', path: '/updatedAt', value: now }
      ]);

    return this.mapToItemEntity(updatedDoc!);
  }

  /**
   * Find the next available item based on queue criteria
   * This implements the logic from the Django version for finding queued items
   */
  async findNextItem(filters: NextItemFilters): Promise<Item | null> {
    try {
      const now = new Date();
      
      // If a specific item ID is provided, return that item if it matches criteria
      if (filters.itemId) {
        const item = await this.findById(filters.itemId, filters.tenantId);
        if (item && this.isItemAvailableForNext(item, filters, now)) {
          return item;
        }
        return null;
      }

      // Build the base query for available items
      // Simplified query to work with existing indexes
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
        { name: '@tenantId', value: filters.tenantId },
        { name: '@projectId', value: filters.projectId },
        { name: '@statusIds', value: filters.statusIds },
        { name: '@now', value: now.toISOString() }
      ];

      // Add clientId filter if provided
      if (filters.clientId) {
        query += ` AND c.clientId = @clientId`;
        parameters.push({ name: '@clientId', value: filters.clientId });
      }

      // Add tag filters using the embedded tags array
      const tagFilters = this.buildTagFilters(filters);
      if (tagFilters.query) {
        query += tagFilters.query;
        parameters.push(...tagFilters.parameters);
      }

      // Remove ORDER BY clause to avoid index issues - we'll sort in memory
      console.log('Next item query:', query);
      console.log('Query parameters:', parameters);

      // Execute the query to get matching items
      const { resources: docs } = await this.itemsContainer.items
        .query({ query, parameters })
        .fetchAll();

      if (!docs || docs.length === 0) {
        console.log('No items found matching criteria');
        return null;
      }

      console.log(`Found ${docs.length} items matching criteria, sorting by priority and creation date`);
      
      // Sort in memory: priority ASC (lower number = higher priority), then by createdAt ASC
      const sortedDocs = docs.sort((a, b) => {
        // Primary sort by priority (ascending - lower numbers first)
        if (a.priority !== b.priority) {
          return a.priority - b.priority;
        }
        // Secondary sort by createdAt (ascending - older items first)
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });

      // Return the first item (highest priority, oldest)
      return this.mapToItemEntity(sortedDocs[0]);

    } catch (error) {
      console.error('Error finding next item:', error);
      throw error;
    }
  }

  /**
   * Check if an item is available for "next item" processing
   */
  private isItemAvailableForNext(item: Item, filters: NextItemFilters, now: Date): boolean {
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
   * This works with the embedded tags array in the item document
   */
  private matchesTagFilters(item: Item, filters: NextItemFilters): boolean {
    // For this implementation, we would need to query the actual tags from the item
    // Since tags are embedded in the Cosmos document but not included in the Item entity,
    // we need to implement this check at the query level in findNextItem
    // This is a fallback implementation
    return true;
  }

  /**
   * Check if an item has the required tags and doesn't have excluded tags
   * This is used at the Cosmos query level with the embedded tags
   */
  private buildTagFilters(filters: NextItemFilters): { query: string; parameters: any[] } {
    let tagQuery = '';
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
        if (tag.startsWith('*') && tag.endsWith('*')) {
          // Contains pattern: *automation* -> automation
          const containsValue = tag.slice(1, -1);
          tagParameters.push({ name: paramName, value: containsValue.toLowerCase() });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE CONTAINS(LOWER(t["value"]), @includeTag${index}))`;
        } else if (tag.startsWith('*')) {
          // Ends with pattern: *ready -> ready
          const endsWithValue = tag.slice(1);
          tagParameters.push({ name: paramName, value: endsWithValue.toLowerCase() });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE ENDSWITH(LOWER(t["value"]), @includeTag${index}))`;
        } else if (tag.endsWith('*')) {
          // Starts with pattern: client* -> client
          const startsWithValue = tag.slice(0, -1);
          tagParameters.push({ name: paramName, value: startsWithValue.toLowerCase() });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE STARTSWITH(LOWER(t["value"]), @includeTag${index}))`;
        } else {
          // Exact match
          tagParameters.push({ name: paramName, value: tag.toLowerCase() });
          return `EXISTS(SELECT VALUE t FROM t IN c.tags WHERE LOWER(t["value"]) = @includeTag${index})`;
        }
      });
      
      tagQuery += ` AND (${includeConditions.join(' AND ')})`;
    }

    // Build exclude filters - item must NOT have ANY specified tags
    if (filters.tagsExclude && filters.tagsExclude.length > 0) {
      const excludeConditions = filters.tagsExclude.map((tag, index) => {
        const paramName = `@excludeTag${index}`;
        
        // Check for wildcard patterns and extract the actual value
        if (tag.startsWith('*') && tag.endsWith('*')) {
          // Contains pattern: *automation* -> automation
          const containsValue = tag.slice(1, -1);
          tagParameters.push({ name: paramName, value: containsValue.toLowerCase() });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE CONTAINS(LOWER(t["value"]), @excludeTag${index}))`;
        } else if (tag.startsWith('*')) {
          // Ends with pattern: *ready -> ready
          const endsWithValue = tag.slice(1);
          tagParameters.push({ name: paramName, value: endsWithValue.toLowerCase() });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE ENDSWITH(LOWER(t["value"]), @excludeTag${index}))`;
        } else if (tag.endsWith('*')) {
          // Starts with pattern: client* -> client
          const startsWithValue = tag.slice(0, -1);
          tagParameters.push({ name: paramName, value: startsWithValue.toLowerCase() });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE STARTSWITH(LOWER(t["value"]), @excludeTag${index}))`;
        } else {
          // Exact match
          tagParameters.push({ name: paramName, value: tag.toLowerCase() });
          return `NOT EXISTS(SELECT VALUE t FROM t IN c.tags WHERE LOWER(t["value"]) = @excludeTag${index})`;
        }
      });
      
      tagQuery += ` AND (${excludeConditions.join(' AND ')})`;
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
      automationId: cosmosDoc.automationId || '',
      clientId: cosmosDoc.clientId || '',
      data: cosmosDoc.data,
      assignedTo: cosmosDoc.assignedTo || '',
      assignedBy: cosmosDoc.assignedBy || '',
      locked: cosmosDoc.locked,
      lockedBy: cosmosDoc.lockedBy || '',
      priority: cosmosDoc.priority,
      lastUpdatedBy: cosmosDoc.lastUpdatedBy || '',
      statusId: cosmosDoc.status.statusId,
      statusName: cosmosDoc.status.statusName || getWorkItemStatusName(cosmosDoc.status.statusId),
      attempts: cosmosDoc.attempts,
      nextReviewDate: cosmosDoc.nextReviewDate,
      createdAt: cosmosDoc.createdAt,
      updatedAt: cosmosDoc.updatedAt,
      deletedAt: cosmosDoc.deletedAt,
    };
  }
}