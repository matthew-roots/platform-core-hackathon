import { ItemService } from "../../../domain/services/item.service";
import { CreateItemRequestDto, ItemResponseDto } from "../../dtos/item.dto";
import { CreateItemInput } from "../../../domain/entities/item.entity";

/**
 * Use case for creating a new item
 */
export class CreateItemUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * Execute the use case
   */
  async execute(dto: CreateItemRequestDto): Promise<ItemResponseDto> {
    // Map DTO to domain input
    const input: CreateItemInput = {
      tenantId: dto.tenantId,
      projectId: dto.projectId,
      automationId: dto.automationId ? dto.automationId : '',
      clientId: dto.clientId ? dto.clientId : '',
      data: dto.data ? dto.data : {},
      assignedTo: dto.assignedTo,
      assignedBy: dto.assignedBy,
      priority: dto.priority,
      statusId: dto.statusId
    };
    
    // Call domain service
    const item = await this.itemService.createItem(input);
    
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