import { CosmosClient, Container } from "@azure/cosmos";
import { TagRepository } from "../../../domain/ports/repositories/tag.repository";
import { EmbeddedTag } from "../../../domain/entities/item.entity";
import {
  ProjectTagSummary,
  TagService,
} from "../../../domain/services/tag.service";
import { IsUUID } from "../../../../_shared/validations";

/**
 * Cosmos DB implementation of the TagRepository
 * Works with embedded tags within item documents
 */
export class CosmosTagRepository implements TagRepository {
  private itemsContainer: Container;

  constructor(
    cosmosClient: CosmosClient,
    databaseId: string = "WorkItemManager",
  ) {
    const database = cosmosClient.database(databaseId);
    this.itemsContainer = database.container("Items");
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
    tenantId: string & IsUUID,
    tagName: string,
  ): Promise<EmbeddedTag[]> {
    // Validate tag name
    const validation = TagService.validateTagName(tagName);
    if (!validation.isValid) {
      throw new Error(validation.error);
    }

    // Get the current item
    const { resource: item } = await this.itemsContainer
      .item(itemId, tenantId)
      .read();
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
    }> = [{ op: "replace", path: "/updatedAt", value: now }];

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

    await this.itemsContainer.item(itemId, tenantId).patch(patchOperations);

    return updatedTags;
  }

  /**
   * Remove tags from an item by tag IDs
   */
  async removeTagsFromItem(
    itemId: string & IsUUID,
    tenantId: string & IsUUID,
    tagIds: string[],
  ): Promise<EmbeddedTag[]> {
    // Get the current item
    const { resource: item } = await this.itemsContainer
      .item(itemId, tenantId)
      .read();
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
    await this.itemsContainer.item(itemId, tenantId).patch([
      { op: "replace" as const, path: "/tags", value: cosmosTagsFormat },
      { op: "replace" as const, path: "/updatedAt", value: now },
    ]);

    return updatedTags;
  }

  /**
   * Get all tags for a specific item
   */
  async getTagsForItem(
    itemId: string & IsUUID,
    tenantId: string & IsUUID,
  ): Promise<EmbeddedTag[]> {
    const { resource: item } = await this.itemsContainer
      .item(itemId, tenantId)
      .read();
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
    tenantId: string & IsUUID,
  ): Promise<ProjectTagSummary[]> {
    const querySpec = {
      query: `
        SELECT c.tags 
        FROM c 
        WHERE c.tenantId = @tenantId 
        AND c.projectId = @projectId 
        AND NOT IS_DEFINED(c.deletedAt)
        AND IS_DEFINED(c.tags)
        AND ARRAY_LENGTH(c.tags) > 0
      `,
      parameters: [
        { name: "@tenantId", value: tenantId },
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
    tenantId: string & IsUUID,
  ): Promise<string[]> {
    const normalizedTagValue = tagValue.toLowerCase();

    const querySpec = {
      query: `
        SELECT c.id 
        FROM c 
        JOIN tag IN c.tags
        WHERE c.tenantId = @tenantId 
        AND c.projectId = @projectId 
        AND NOT IS_DEFINED(c.deletedAt)
        AND LOWER(tag.value) = @tagValue
      `,
      parameters: [
        { name: "@tenantId", value: tenantId },
        { name: "@projectId", value: projectId },
        { name: "@tagValue", value: normalizedTagValue },
      ],
    };

    const { resources: items } = await this.itemsContainer.items
      .query(querySpec)
      .fetchAll();
    return items.map((item) => item.id);
  }
}
