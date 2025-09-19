import { WorkItemStatus } from "@roots-ai/platform-types/work-item-status";
import {
  CreateItemRequestDto,
  UpdateItemRequestDto,
  GetItemsRequestDto,
  GetNextItemRequestDto,
} from "@/work-item/application/dtos/item.dto";
import {
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import {
  ItemFilters,
  NextItemFilters,
} from "@/work-item/domain/ports/repositories/item.repository";
/**
 * Request mappers for converting DTOs to domain input objects
 */
export class ItemRequestMapper {
  /**
   * Map CreateItemRequestDto to domain CreateItemInput
   */
  static toCreateInput(
    dto: CreateItemRequestDto,
    organizationId: string,
  ): CreateItemInput {
    return {
      organizationId: organizationId,
      projectId: dto.projectId,
      automationId: dto.automationId,
      clientId: dto.clientId || "",
      data: dto.data || {},
      assignedTo: dto.assignedTo,
      assignedBy: dto.assignedBy,
      priority: dto.priority,
      statusId: dto.statusId,
      nextReviewDate: dto.nextReviewDate,
      deletedAt: dto.deletedAt,
    };
  }

  /**
   * Map UpdateItemRequestDto to domain UpdateItemInput
   */
  static toUpdateInput(dto: UpdateItemRequestDto): UpdateItemInput {
    return {
      data: dto.data,
      assignedTo: dto.assignedTo,
      assignedBy: dto.assignedBy,
      locked: dto.locked,
      lockedBy: dto.lockedBy,
      priority: dto.priority,
      lastUpdatedBy: dto.lastUpdatedBy,
      statusId: dto.statusId,
      attempts: dto.attempts,
      nextReviewDate: dto.nextReviewDate,
      deletedAt: dto.deletedAt,
    };
  }

  /**
   * Map GetItemsRequestDto to domain ItemFilters
   */
  static toFilters(dto?: GetItemsRequestDto): ItemFilters {
    if (!dto) {
      return {
        page: 1,
        limit: 20,
      };
    }

    return {
      organizationId: dto.organizationId,
      projectId: dto.projectId,
      statusId: dto.statusId,
      assignedTo: dto.assignedTo,
      locked: dto.locked,
      page: dto.page || 1,
      limit: dto.limit || 20,
    };
  }

  /**
   * Map GetNextItemRequestDto to domain NextItemFilters
   */
  static toNextItemFilters(
    dto: GetNextItemRequestDto,
    organizationId: string,
  ): NextItemFilters {
    const nextItemStatusIds = [
      WorkItemStatus.QUEUED,
      WorkItemStatus.DEFERRED,
      WorkItemStatus.RETRYING,
    ];

    return {
      organizationId,
      projectId: dto.projectId,
      itemId: dto.itemId,
      clientId: dto.clientId,
      tagsInclude: dto.tagsInclude,
      tagsExclude: dto.tagsExclude,
      statusIds: nextItemStatusIds,
    };
  }
}
