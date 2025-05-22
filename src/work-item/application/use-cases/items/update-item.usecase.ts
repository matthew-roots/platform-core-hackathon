import { ItemService } from "../../../domain/services/item.service";
import { UpdateItemRequestDto, ItemResponseDto } from "../../dtos/item.dto";
import { UpdateItemInput } from "../../../domain/entities/item.entity";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for updating an existing item
 */
export class UpdateItemUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * Execute the use case
   */
  async execute(id: string, dto: UpdateItemRequestDto): Promise<ItemResponseDto> {
    // Check if the item exists
    const existingItem = await this.itemService.findItemById(id);
    if (!existingItem) {
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }
    
    // Map DTO to domain input
    const input: UpdateItemInput = {
      data: dto.data,
      assignedTo: dto.assignedTo,
      assignedBy: dto.assignedBy,
      locked: dto.locked,
      lockedBy: dto.lockedBy,
      priority: dto.priority,
      lastUpdatedBy: dto.lastUpdatedBy,
      statusId: dto.statusId,
      attempts: dto.attempts
    };
    
    // Call domain service
    const item = await this.itemService.updateItem(id, input);
    
    // Map domain entity to response DTO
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