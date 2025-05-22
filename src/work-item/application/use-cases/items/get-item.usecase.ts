import { ItemService } from "../../../domain/services/item.service";
import { ItemResponseDto } from "../../dtos/item.dto";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for retrieving a specific item
 */
export class GetItemUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * Get item by ID
   */
  async executeById(id: string): Promise<ItemResponseDto> {
    const item = await this.itemService.findItemById(id);
    if (!item) {
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }
    
    return {
      id: item.id,
      tenantId: item.tenantId,
      displayId: item.displayId,
      projectId: item.projectId,
      automationId: item.automationId,
      clientId: item.clientId,
      data: item.data,
      assignedTo: item.assignedTo,
      assignedBy: item.assignedBy,
      locked: item.locked,
      lockedBy: item.lockedBy,
      priority: item.priority,
      lastUpdatedBy: item.lastUpdatedBy,
      statusId: item.statusId,
      attempts: item.attempts,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    };
  }
  
  /**
   * Get item by project ID and display ID
   */
  async executeByDisplayId(projectId: string, displayId: number): Promise<ItemResponseDto> {
    const item = await this.itemService.findItemByDisplayId(projectId, displayId);
    if (!item) {
      throw new APIError(ErrCode.NotFound, `Item with display ID ${displayId} not found in project ${projectId}`);
    }
    
    return {
      id: item.id,
      tenantId: item.tenantId,
      displayId: item.displayId,
      projectId: item.projectId,
      automationId: item.automationId,
      clientId: item.clientId,
      data: item.data,
      assignedTo: item.assignedTo,
      assignedBy: item.assignedBy,
      locked: item.locked,
      lockedBy: item.lockedBy,
      priority: item.priority,
      lastUpdatedBy: item.lastUpdatedBy,
      statusId: item.statusId,
      attempts: item.attempts,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    };
  }
}