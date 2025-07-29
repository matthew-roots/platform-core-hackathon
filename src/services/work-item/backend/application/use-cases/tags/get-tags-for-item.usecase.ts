import { TagRepository } from "@/services/work-item/backend/domain/ports/repositories/tag.repository";
import { ItemRepository } from "@/services/work-item/backend/domain/ports/repositories/item.repository";
import { EmbeddedTag } from "@/services/work-item/backend/domain/entities/item.entity";
import { ItemNotFoundError } from "@/services/work-item/backend/domain/errors";

/**
 * Use case for retrieving all tags for a specific item
 */
export class GetTagsForItemUseCase {
  constructor(
    private tagRepository: TagRepository,
    private itemRepository: ItemRepository,
  ) {}

  /**
   * Get all tags for an item
   */
  async execute(itemId: string, tenantId: string): Promise<EmbeddedTag[]> {
    // Ensure item exists
    const item = await this.itemRepository.findById(itemId, tenantId);
    if (!item) {
      throw new ItemNotFoundError(itemId, tenantId);
    }

    // Get tags using repository
    return this.tagRepository.getTagsForItem(itemId, tenantId);
  }
}
