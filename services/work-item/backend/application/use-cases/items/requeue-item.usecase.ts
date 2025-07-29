import { ItemService } from "@/services/work-item/backend/domain/services/item.service";
import { Item } from "@/services/work-item/backend/domain/entities/item.entity";
import { WorkItemStatus } from "@/services/work-item/backend/domain/constants/work-item-status.enum";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for requeuing an existing item
 */
export class RequeueItemUseCase {
  constructor(private itemService: ItemService) {}

  /**
   * Execute the requeue use case
   */
  async execute(automationId: string, tenantId: string): Promise<Item> {
    // Find the existing item by automation ID
    const existingItem = await this.itemService.findItemByAutomationId(
      automationId,
      tenantId,
    );
    if (!existingItem) {
      throw new APIError(
        ErrCode.NotFound,
        `Item with automation ID ${automationId} not found`,
      );
    }

    // Create a new item based on the existing one with reset status
    const createInput = {
      tenantId: existingItem.tenantId,
      projectId: existingItem.projectId,
      automationId: existingItem.automationId,
      clientId: existingItem.clientId,
      priority: existingItem.priority,
      statusId: WorkItemStatus.QUEUED, // Reset to initial status using constant
      data: existingItem.data,
      assignedBy: existingItem.assignedBy,
    };

    // Create the new item
    return await this.itemService.createItem(createInput);
  }
}
