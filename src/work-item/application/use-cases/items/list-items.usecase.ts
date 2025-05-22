import { ItemService } from "../../../domain/services/item.service";
import { GetItemsRequestDto, ItemsListResponseDto } from "../../dtos/item.dto";
import { ItemFilters } from "../../../domain/ports/repositories/item.repository";

/**
 * Use case for listing items with optional filtering
 */
export class ListItemsUseCase {
  constructor(private itemService: ItemService) {}
  
  /**
   * List all items with optional filtering
   */
  async execute(filters?: GetItemsRequestDto): Promise<ItemsListResponseDto> {
    // Map DTO to domain filters
    const itemFilters: ItemFilters = {
      tenantId: filters?.tenantId,
      projectId: filters?.projectId,
      statusId: filters?.statusId,
      assignedTo: filters?.assignedTo,
      locked: filters?.locked,
      page: filters?.page || 1,
      limit: filters?.limit || 20
    };
    
    // Get items from domain service
    const result = await this.itemService.listItems(itemFilters);
    
    // Map domain result to response DTO
    return {
      items: result.items.map(item => ({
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
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
      hasMore: result.hasMore
    };
  }
  
  /**
   * List items for a specific project
   */
  async executeByProject(projectId: string, filters?: GetItemsRequestDto): Promise<ItemsListResponseDto> {
    // Map DTO to domain filters
    const itemFilters: ItemFilters = {
      tenantId: filters?.tenantId,
      statusId: filters?.statusId,
      assignedTo: filters?.assignedTo,
      locked: filters?.locked,
      page: filters?.page || 1,
      limit: filters?.limit || 20
    };
    
    // Get items from domain service
    const result = await this.itemService.listItemsByProject(projectId, itemFilters);
    
    // Map domain result to response DTO
    return {
      items: result.items.map(item => ({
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
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
      hasMore: result.hasMore
    };
  }
}