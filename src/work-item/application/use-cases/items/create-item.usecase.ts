import { ItemService } from "../../../domain/services/item.service";
import { CreateItemInput, Item } from "../../../domain/entities/item.entity";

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