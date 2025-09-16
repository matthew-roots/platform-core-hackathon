import log from "encore.dev/log";
import { v7 as uuidv7 } from "uuid";
import { prisma } from "@/db/connection";
import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";
import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";
import { ProjectTagSummary } from "@/work-item/domain/services/tag.service";
import { IsUUID } from "@roots-ai/platform-types/validations";

/**
 * Postgres implementation of TagRepository
 */
export class PostgresTagRepository implements TagRepository {
  /**
   * Add a tag to a work item
   */
  async addTagToItem(
    itemId: string,
    tenantId: string,
    tagName: string,
  ): Promise<EmbeddedTag[]> {
    try {
      // Create the new tag
      await prisma.itemTag.create({
        data: {
          id: uuidv7() as string & IsUUID,
          tenantId: tenantId as string & IsUUID,
          itemId: itemId as string & IsUUID,
          value: tagName.trim().toLowerCase(),
        },
      });

      // Return all tags for the item
      return this.getTagsForItem(itemId, tenantId);
    } catch (error) {
      log.error("Failed to add tag to item", {
        error,
        itemId,
        tenantId,
        tagName,
      });
      throw new Error(`Failed to add tag to item: ${error}`);
    }
  }

  /**
   * Remove tags from a work item
   */
  async removeTagsFromItem(
    itemId: string,
    tenantId: string,
    tagIds: string[],
  ): Promise<EmbeddedTag[]> {
    try {
      // Delete the specified tags
      await prisma.itemTag.deleteMany({
        where: {
          tenantId: tenantId as string & IsUUID,
          itemId: itemId as string & IsUUID,
          id: {
            in: tagIds.map((id) => id as string & IsUUID),
          },
        },
      });

      // Return remaining tags for the item
      return this.getTagsForItem(itemId, tenantId);
    } catch (error) {
      log.error("Failed to remove tags from item", {
        error,
        itemId,
        tenantId,
        tagIds,
      });
      throw new Error(`Failed to remove tags from item: ${error}`);
    }
  }

  /**
   * Get all tags for a work item
   */
  async getTagsForItem(
    itemId: string,
    tenantId: string,
  ): Promise<EmbeddedTag[]> {
    try {
      const tags = await prisma.itemTag.findMany({
        where: {
          tenantId: tenantId as string & IsUUID,
          itemId: itemId as string & IsUUID,
        },
        orderBy: {
          createdAt: "asc",
        },
      });

      return tags.map((tag) => ({
        id: tag.id,
        value: tag.value,
        createdAt: tag.createdAt,
        updatedAt: tag.updatedAt,
      }));
    } catch (error) {
      log.error("Failed to get tags for item", { error, itemId, tenantId });
      throw new Error(`Failed to get tags for item: ${error}`);
    }
  }

  /**
   * Get tag summary for a project
   */
  async getProjectTags(
    projectId: string,
    tenantId: string,
  ): Promise<ProjectTagSummary[]> {
    try {
      // Use Prisma's groupBy for efficient aggregation
      const tagGroups = await prisma.itemTag.groupBy({
        by: ['value'],
        where: {
          tenantId: tenantId as string & IsUUID,
          item: {
            projectId: projectId as string & IsUUID,
            tenantId: tenantId as string & IsUUID,
            deletedAt: null,
          },
        },
        _count: true,
        _max: {
          createdAt: true,
        },
        orderBy: [
          { _count: { value: 'desc' } },
          { value: 'asc' },
        ],
      });

      return tagGroups.map((group) => ({
        tag: group.value,
        count: typeof group._count === 'number' ? group._count : 0,
        lastUsed: group._max?.createdAt || new Date(),
      }));
    } catch (error) {
      log.error("Failed to get project tags", { error, projectId, tenantId });
      throw new Error(`Failed to get project tags: ${error}`);
    }
  }

  /**
   * Find work items by tag value
   */
  async findItemsByTag(
    tagValue: string,
    projectId: string,
    tenantId: string,
  ): Promise<string[]> {
    try {
      const results = await prisma.itemTag.findMany({
        where: {
          tenantId: tenantId as string & IsUUID,
          value: tagValue.trim().toLowerCase(),
          item: {
            projectId: projectId as string & IsUUID,
            tenantId: tenantId as string & IsUUID,
            deletedAt: null,
          },
        },
        select: {
          itemId: true,
        },
      });

      return results.map((result) => result.itemId);
    } catch (error) {
      log.error("Failed to find items by tag", {
        error,
        tagValue,
        projectId,
        tenantId,
      });
      throw new Error(`Failed to find items by tag: ${error}`);
    }
  }
}
