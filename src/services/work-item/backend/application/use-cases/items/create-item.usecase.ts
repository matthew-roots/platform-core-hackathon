import { ItemService } from "@/services/work-item/backend/domain/services/item.service";
import {
  CreateItemInput,
  Item,
} from "@/services/work-item/backend/domain/entities/item.entity";

/**
 * Use case for creating a new item
 */
export class CreateItemUseCase {
  constructor(private itemService: ItemService) {}

  /**
   * Execute the use case
   */
  async execute(input: CreateItemInput): Promise<Item> {
    // Call domain service
    return await this.itemService.createItem(input);
  }
}
