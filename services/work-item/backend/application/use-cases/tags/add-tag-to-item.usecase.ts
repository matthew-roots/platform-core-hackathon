import { TagRepository } from "@/services/work-item/backend/domain/ports/repositories/tag.repository";
import { ItemRepository } from "@/services/work-item/backend/domain/ports/repositories/item.repository";
import { EmbeddedTag } from "@/services/work-item/backend/domain/entities/item.entity";
import { TagService } from "@/services/work-item/backend/domain/services/tag.service";
import {
  ItemNotFoundError,
  ValidationError,
} from "@/services/work-item/backend/domain/errors";

/**
 * Use case for adding a tag to an item
 */
export class AddTagToItemUseCase {
  constructor(
    private tagRepository: TagRepository,
    private itemRepository: ItemRepository,
  ) {}

  /**
   * Add a tag to an item
   */
  async execute(
    itemId: string,
    tenantId: string,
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
    const item = await this.itemRepository.findById(itemId, tenantId);
    if (!item) {
      throw new ItemNotFoundError(itemId, tenantId);
    }

    // Add tag using repository
    return this.tagRepository.addTagToItem(itemId, tenantId, tagName);
  }
}
