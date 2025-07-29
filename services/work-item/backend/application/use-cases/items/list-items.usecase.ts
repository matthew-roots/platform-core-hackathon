import { ItemService } from "@/services/work-item/backend/domain/services/item.service";
import {
  ItemFilters,
  ItemPaginated,
} from "@/services/work-item/backend/domain/ports/repositories/item.repository";

/**
 * Use case for listing items with optional filtering
 */
export class ListItemsUseCase {
  constructor(private itemService: ItemService) {}

  /**
   * List all items with optional filtering
   */
  async execute(filters?: ItemFilters): Promise<ItemPaginated> {
    return await this.itemService.listItems(filters);
  }

  /**
   * List items for a specific project
   */
  async executeByProject(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated> {
    return await this.itemService.listItemsByProject(projectId, filters);
  }
}
