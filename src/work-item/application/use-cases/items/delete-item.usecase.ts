import { ItemService } from "../../../domain/services/item.service";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for deleting an item
 */
export class DeleteItemUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * Execute the use case
   */
  async execute(id: string, tenantId: string): Promise<void> {
    try {
      await this.itemService.deleteItem(id, tenantId);
    } catch (error) {
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }
  }
}