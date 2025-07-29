import { TagRepository } from "@/services/work-item/backend/domain/ports/repositories/tag.repository";
import { ItemRepository } from "@/services/work-item/backend/domain/ports/repositories/item.repository";
import { EmbeddedTag } from "@/services/work-item/backend/domain/entities/item.entity";
import { ItemNotFoundError } from "@/services/work-item/backend/domain/errors";

/**
 * Use case for removing tags from an item
 */
export class RemoveTagsFromItemUseCase {
  constructor(
    private tagRepository: TagRepository,
    private itemRepository: ItemRepository,
  ) {}

  /**
   * Remove tags from an item by tag IDs
   */
  async execute(
    itemId: string,
    tenantId: string,
    tagIds: string[],
  ): Promise<EmbeddedTag[]> {
    // Ensure item exists
    const item = await this.itemRepository.findById(itemId, tenantId);
    if (!item) {
      throw new ItemNotFoundError(itemId, tenantId);
    }

    // Remove tags using repository
    return this.tagRepository.removeTagsFromItem(itemId, tenantId, tagIds);
  }
}
