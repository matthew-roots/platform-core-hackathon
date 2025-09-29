import { ItemService } from "@/work-item/domain/services/item.service";
import {
  ItemFilters,
  ItemPaginated,
} from "@/work-item/domain/ports/repositories/item.repository";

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

  /**
   * List items for a specific project with full nested data
   */
  async executeByProjectWithFullData(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated> {
    return await this.itemService.listItemsByProjectWithFullData(
      projectId,
      filters,
    );
  }
}
