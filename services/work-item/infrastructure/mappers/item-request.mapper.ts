import {
  CreateItemRequestDto,
  UpdateItemRequestDto,
  GetItemsRequestDto,
} from "@/work-item/application/dtos/item.dto";
import {
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import {
  ItemFilters,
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
      flowExecutionId: dto.flowExecutionId,
      assignedTo: dto.assignedTo,
      assignedBy: dto.assignedBy,
      status: dto.status,
    };
  }

  /**
   * Map UpdateItemRequestDto to domain UpdateItemInput
   */
  static toUpdateInput(dto: UpdateItemRequestDto): UpdateItemInput {
    return {
      assignedTo: dto.assignedTo,
      assignedBy: dto.assignedBy,
      lastUpdatedBy: dto.lastUpdatedBy,
      status: dto.status,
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
      status: dto.status,
      assignedTo: dto.assignedTo,
      page: dto.page || 1,
      limit: dto.limit || 20,
    };
  }

}
