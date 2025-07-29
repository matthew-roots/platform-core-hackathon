import { EmbeddedTag } from "@/services/work-item/backend/domain/entities/item.entity";
import { ProjectTagSummary } from "@/services/work-item/backend/domain/services/tag.service";

/**
 * Tag repository interface for operations on embedded tags within items
 */
export interface TagRepository {
  // Operations on embedded tags within items
  addTagToItem(
    itemId: string,
    tenantId: string,
    tagName: string,
  ): Promise<EmbeddedTag[]>;
  removeTagsFromItem(
    itemId: string,
    tenantId: string,
    tagIds: string[],
  ): Promise<EmbeddedTag[]>;
  getTagsForItem(itemId: string, tenantId: string): Promise<EmbeddedTag[]>;

  // Project-level tag aggregation
  getProjectTags(
    projectId: string,
    tenantId: string,
  ): Promise<ProjectTagSummary[]>;

  // Search and filtering
  findItemsByTag(
    tagValue: string,
    projectId: string,
    tenantId: string,
  ): Promise<string[]>; // Returns item IDs
}
