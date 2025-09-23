import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";
import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";
import { TagService } from "@/work-item/domain/services/tag.service";
import { ItemNotFoundError, ValidationError } from "@/work-item/domain/errors";

/**
 * Use case for adding a tag to an item
 */
export class AddTagToItemUseCase {
  constructor(
    private tagRepository: TagRepository,
    private itemRepository: ItemRepository,
  ) { }

  /**
   * Add a tag to an item
   */
  async execute(
    itemId: string,
    organizationId: string,
    tagName: string,
  ): Promise<EmbeddedTag[]> {
    // Validate tag name
    const validation = TagService.validateTagName(tagName);
    if (!validation.isValid) {
      throw new ValidationError(
        "tagName",
        validation.error || "Invalid tag name",
        tagName,
      );
    }

    // Ensure item exists
    const item = await this.itemRepository.findById(itemId, organizationId);
    if (!item) {
      throw new ItemNotFoundError(itemId, organizationId);
    }

    // Add tag using repository
    return this.tagRepository.addTagToItem(itemId, organizationId, tagName);
  }
}
