import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";
import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";
import { ItemNotFoundError } from "@/work-item/domain/errors";

/**
 * Use case for retrieving all tags for a specific item
 */
export class GetTagsForItemUseCase {
  constructor(
    private tagRepository: TagRepository,
    private itemRepository: ItemRepository,
  ) { }

  /**
   * Get all tags for an item
   */
  async execute(
    itemId: string,
    organizationId: string,
  ): Promise<EmbeddedTag[]> {
    // Ensure item exists
    const item = await this.itemRepository.findById(itemId, organizationId);
    if (!item) {
      throw new ItemNotFoundError(itemId, organizationId);
    }

    // Get tags using repository
    return this.tagRepository.getTagsForItem(itemId, organizationId);
  }
}
