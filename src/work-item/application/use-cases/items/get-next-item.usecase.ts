import { ItemService } from "../../../domain/services/item.service";
import { Item } from "../../../domain/entities/item.entity";
import { NextItemFilters } from "../../../domain/ports/repositories/item.repository";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for retrieving the next available item from a queue
 */
export class GetNextItemUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * Get the next item based on filters and queue criteria
   * This will also lock the item and update its status to IN_PROGRESS
   */
  async execute(filters: NextItemFilters, lastUpdatedBy: string): Promise<{ item: Item; previousStatus: number }> {
    // Find the next available item
    const item = await this.itemService.findNextItem(filters);
    
    if (!item) {
      throw new APIError(ErrCode.NotFound, "No available items found matching the criteria");
    }
    
    const previousStatus = item.statusId;
    
    // Lock the item and update status to IN_PROGRESS
    const updatedItem = await this.itemService.lockAndProgressItem(item.id, lastUpdatedBy, filters.tenantId);
    
    return { item: updatedItem, previousStatus };
  }
}
