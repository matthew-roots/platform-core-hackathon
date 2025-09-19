import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";
import { ProjectTagSummary } from "@/work-item/domain/services/tag.service";

/**
 * Tag repository interface for operations on embedded tags within items
 */
export interface TagRepository {
  // Operations on embedded tags within items
  addTagToItem(
    itemId: string,
    organizationId: string,
    tagName: string,
  ): Promise<EmbeddedTag[]>;
  removeTagsFromItem(
    itemId: string,
    organizationId: string,
    tagIds: string[],
  ): Promise<EmbeddedTag[]>;
  getTagsForItem(
    itemId: string,
    organizationId: string,
  ): Promise<EmbeddedTag[]>;

  // Project-level tag aggregation
  getProjectTags(
    projectId: string,
    organizationId: string,
  ): Promise<ProjectTagSummary[]>;

  // Search and filtering
  findItemsByTag(
    tagValue: string,
    projectId: string,
    organizationId: string,
  ): Promise<string[]>; // Returns item IDs
}
