import { CosmosClient, Container } from "@azure/cosmos";
import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";
import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";
import {
  ProjectTagSummary,
  TagService,
} from "@/work-item/domain/services/tag.service";
import { IsUUID } from "@/types/validations";
import { ItemRepositoryCapabilities } from "@/work-item/domain/ports/repositories/item.repository";
import { useLocalCosmos } from "@/work-item/infrastructure/config/cosmos.config";

/**
 * Cosmos DB implementation of the TagRepository
 * Works with embedded tags within item documents
 */
export class CosmosTagRepository implements TagRepository {
  private itemsContainer: Container;
  private isLocalEnvironment: boolean;

  constructor(
    cosmosClient: CosmosClient,
    databaseId: string = "WorkItemManager",
  ) {
    const database = cosmosClient.database(databaseId);
    this.itemsContainer = database.container("Items");
    this.isLocalEnvironment = useLocalCosmos;
  }

  /**
   * Get repository capabilities based on environment
   *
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
    return {
      supportsAdvancedTagFiltering: true,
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
      // Query to get the projectId if not provided
      const querySpec = {
        query:
          "SELECT * FROM c WHERE c.id = @id AND c.organizationId = @organizationId AND NOT IS_DEFINED(c.deletedAt)",
        parameters: [
          { name: "@id", value: itemId },
          { name: "@organizationId", value: organizationId },
        ],
      };
      const { resources: docs } = await this.itemsContainer.items
        .query(querySpec)
        .fetchAll();
      if (docs.length === 0) {
        throw new Error(`Item with ID ${itemId} not found`);
      }
      projectId = docs[0].projectId;
    }

    const partitionKey = this.buildPartitionKey(
      itemId,
      organizationId,
      projectId,
    );
    return this.itemsContainer.item(itemId, partitionKey);
  }

  /**
   * Convert domain EmbeddedTag (with Date objects) to Cosmos format (with string dates)
   */
  private tagToCosmosFormat(tag: EmbeddedTag) {
    return {
      id: tag.id,
      value: tag.value,
      createdAt: tag.createdAt.toISOString(),
      updatedAt: tag.updatedAt.toISOString(),
    };
  }

  /**
   * Convert Cosmos tag (with string dates) to domain EmbeddedTag (with Date objects)
   */
  private tagFromCosmosFormat(cosmosTag: any): EmbeddedTag {
    return {
      id: cosmosTag.id,
      value: cosmosTag.value,
      createdAt: new Date(cosmosTag.createdAt),
      updatedAt: new Date(cosmosTag.updatedAt),
    };
  }

  /**
   * Add a tag to an item
   */
  async addTagToItem(
    itemId: string & IsUUID,
    organizationId: string & IsUUID,
    tagName: string,
  ): Promise<EmbeddedTag[]> {
    // Validate tag name
    const validation = TagService.validateTagName(tagName);
    if (!validation.isValid) {
      throw new Error(validation.error);
    }

    // Get the current item using proper partition key
    const itemRef = await this.getItemReference(itemId, organizationId);
    const { resource: item } = await itemRef.read();
    if (!item || item.deletedAt) {
      throw new Error(`Item with ID ${itemId} not found`);
    }

    // Convert cosmos tags to domain format
    const existingTags: EmbeddedTag[] = (item.tags || []).map(
      this.tagFromCosmosFormat,
    );
    const updatedTags = TagService.addTagToItem(existingTags, tagName);

    // Convert back to cosmos format for storage
    const cosmosTagsFormat = updatedTags.map((tag) =>
      this.tagToCosmosFormat(tag),
    );

    // Update the item with new tags
    const now = new Date();

    // Use different operations based on whether tags field exists
    const patchOperations: Array<{
      op: "replace" | "add";
      path: string;
      value: any;
    }> = [{ op: "replace", path: "/updatedAt", value: now.toISOString() }];

    if (item.tags) {
      // Tags field exists, replace it
      patchOperations.unshift({
        op: "replace",
        path: "/tags",
        value: cosmosTagsFormat,
      });
    } else {
      // Tags field doesn't exist, add it
      patchOperations.unshift({
        op: "add",
        path: "/tags",
        value: cosmosTagsFormat,
      });
    }

    // Try replace operation instead of patch for vnext:preview compatibility
    if (this.isLocalEnvironment) {
      // For local environment, use replace to avoid vnext:preview patch issues
      const updatedItem = {
        ...item,
        tags: cosmosTagsFormat,
        updatedAt: now.toISOString(),
      };
      await itemRef.replace(updatedItem);
    } else {
      // For deployed environment, use patch operations
      await itemRef.patch({
        operations: patchOperations,
      } as any);
    }

    return updatedTags;
  }

  /**
   * Remove tags from an item by tag IDs
   */
  async removeTagsFromItem(
    itemId: string & IsUUID,
    organizationId: string & IsUUID,
    tagIds: string[],
  ): Promise<EmbeddedTag[]> {
    // Get the current item using proper partition key
    const itemRef = await this.getItemReference(itemId, organizationId);
    const { resource: item } = await itemRef.read();
    if (!item || item.deletedAt) {
      throw new Error(`Item with ID ${itemId} not found`);
    }

    // Convert cosmos tags to domain format, remove specified tags, then convert back
    const existingTags: EmbeddedTag[] = (item.tags || []).map(
      this.tagFromCosmosFormat,
    );
    const updatedTags = TagService.removeTagsFromItem(existingTags, tagIds);
    const cosmosTagsFormat = updatedTags.map((tag) =>
      this.tagToCosmosFormat(tag),
    );

    // Update the item with modified tags
    const now = new Date();

    if (this.isLocalEnvironment) {
      // For local environment, use replace to avoid vnext:preview patch issues
      const updatedItem = {
        ...item,
        tags: cosmosTagsFormat,
        updatedAt: now.toISOString(),
      };
      await itemRef.replace(updatedItem);
    } else {
      // For deployed environment, use patch operations
      await itemRef.patch({
        operations: [
          { op: "replace" as const, path: "/tags", value: cosmosTagsFormat },
          {
            op: "replace" as const,
            path: "/updatedAt",
            value: now.toISOString(),
          },
        ],
      } as any);
    }

    return updatedTags;
  }

  /**
   * Get all tags for a specific item
   */
  async getTagsForItem(
    itemId: string & IsUUID,
    organizationId: string & IsUUID,
  ): Promise<EmbeddedTag[]> {
    const itemRef = await this.getItemReference(itemId, organizationId);
    const { resource: item } = await itemRef.read();
    if (!item || item.deletedAt) {
      throw new Error(`Item with ID ${itemId} not found`);
    }

    return (item.tags || []).map(this.tagFromCosmosFormat);
  }

  /**
   * Get aggregated tags for a project
   */
  async getProjectTags(
    projectId: string & IsUUID,
    organizationId: string & IsUUID,
  ): Promise<ProjectTagSummary[]> {
    const querySpec = {
      query: `
        SELECT c.tags 
        FROM c 
        WHERE c.organizationId = @organizationId 
        AND c.projectId = @projectId 
        AND NOT IS_DEFINED(c.deletedAt)
        AND IS_DEFINED(c.tags)
        AND ARRAY_LENGTH(c.tags) > 0
      `,
      parameters: [
        { name: "@organizationId", value: organizationId },
        { name: "@projectId", value: projectId },
      ],
    };

    const { resources: items } = await this.itemsContainer.items
      .query(querySpec)
      .fetchAll();

    // Extract all tags arrays, convert to domain format, and aggregate them
    const allTagsArrays: EmbeddedTag[][] = items.map((item) =>
      (item.tags || []).map(this.tagFromCosmosFormat),
    );
    return TagService.aggregateProjectTags(allTagsArrays);
  }

  /**
   * Find items that have a specific tag
   */
  async findItemsByTag(
    tagValue: string,
    projectId: string & IsUUID,
    organizationId: string & IsUUID,
  ): Promise<string[]> {
    // Try with bracket notation for property access
    const querySpec = {
      query: `
        SELECT DISTINCT c["id"]
        FROM c
        JOIN tag IN c["tags"]
        WHERE c["organizationId"] = @organizationId 
        AND c["projectId"] = @projectId 
        AND NOT IS_DEFINED(c["deletedAt"])
        AND tag["value"] = @tagValue
      `,
      parameters: [
        { name: "@organizationId", value: organizationId },
        { name: "@projectId", value: projectId },
        { name: "@tagValue", value: tagValue },
      ],
    };

    const { resources: items } = await this.itemsContainer.items
      .query(querySpec)
      .fetchAll();
    return items.map((item) => item.id);
  }
}
