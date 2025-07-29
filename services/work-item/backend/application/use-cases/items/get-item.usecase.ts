import { ItemService } from "@/services/work-item/backend/domain/services/item.service";
import { Item } from "@/services/work-item/backend/domain/entities/item.entity";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for retrieving a specific item
 */
export class GetItemUseCase {
  constructor(private itemService: ItemService) {}

  /**
   * Get item by ID
   */
  async executeById(id: string, tenantId: string): Promise<Item> {
    const item = await this.itemService.findItemById(id, tenantId);
    if (!item) {
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }

    return item;
  }

  /**
   * Get item by project ID and display ID
   */
  async executeByDisplayId(
    projectId: string,
    displayId: number,
    tenantId: string,
  ): Promise<Item> {
    const item = await this.itemService.findItemByDisplayId(
      projectId,
      displayId,
      tenantId,
    );
    if (!item) {
      throw new APIError(
        ErrCode.NotFound,
        `Item with display ID ${displayId} not found in project ${projectId}`,
      );
    }

    return item;
  }

  /**
   * Get item by automation ID
   */
  async executeByAutomationId(
    automationId: string,
    tenantId: string,
  ): Promise<Item> {
    const item = await this.itemService.findItemByAutomationId(
      automationId,
      tenantId,
    );
    if (!item) {
      throw new APIError(
        ErrCode.NotFound,
        `Item with automation ID ${automationId} not found`,
      );
    }

    return item;
  }
}
