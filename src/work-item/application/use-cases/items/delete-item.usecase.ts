import { ItemService } from "../../../domain/services/item.service";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for deleting an existing item
 */
export class DeleteItemUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * Execute the use case
   */
  async execute(id: string): Promise<void> {
    // Check if the item exists
    const existingItem = await this.itemService.findItemById(id);
    if (!existingItem) {
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }
    
    // Call domain service to delete the item
    await this.itemService.deleteItem(id);
  }
}