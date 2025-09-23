import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";
import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";
import { ItemNotFoundError } from "@/work-item/domain/errors";

/**
 * Use case for removing tags from an item
 */
export class RemoveTagsFromItemUseCase {
  constructor(
    private tagRepository: TagRepository,
    private itemRepository: ItemRepository,
  ) { }

  /**
   * Remove tags from an item by tag IDs
   */
  async execute(
    itemId: string,
    organizationId: string,
    tagIds: string[],
  ): Promise<EmbeddedTag[]> {
    // Ensure item exists
    const item = await this.itemRepository.findById(itemId, organizationId);
    if (!item) {
      throw new ItemNotFoundError(itemId, organizationId);
    }

    // Remove tags using repository
    return this.tagRepository.removeTagsFromItem(
      itemId,
      organizationId,
      tagIds,
    );
  }
}
