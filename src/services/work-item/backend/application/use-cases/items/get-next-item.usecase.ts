import { ItemService } from "@/services/work-item/backend/domain/services/item.service";
import { Item } from "@/services/work-item/backend/domain/entities/item.entity";
import { NextItemFilters } from "@/services/work-item/backend/domain/ports/repositories/item.repository";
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
  async execute(
    filters: NextItemFilters,
    lastUpdatedBy: string,
  ): Promise<{ item: Item; previousStatus: number }> {
    // Set the lastUpdatedBy in filters so the repository can use it for atomic locking
    const filtersWithUser = { ...filters, lastUpdatedBy };

    // Find and atomically lock the next available item
    const item = await this.itemService.findNextItem(filtersWithUser);

    if (!item) {
      throw new APIError(
        ErrCode.NotFound,
        "No available items found matching the criteria",
      );
    }

    // The item is already locked and moved to IN_PROGRESS by findNextItem
    // Return the status it had before locking (should be QUEUED = 1)
    const previousStatus = 1; // QUEUED status

    return { item, previousStatus };
  }
}
