import {
  CreateItemRequestDto,
  UpdateItemRequestDto,
  GetItemsRequestDto,
} from "@/work-item/application/dtos/item.dto";
import {
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import { ItemFilters } from "@/work-item/domain/ports/repositories/item.repository";
import { IsUUID } from "@roots-ai/platform-types/validations";
import { v7 as uuidv7 } from "uuid";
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
      organizationId: organizationId as string & IsUUID,
      projectId: dto.projectId as string & IsUUID,
      flowExecutionId: uuidv7() as string & IsUUID, // Generate a placeholder flow execution ID
      assignedTo: dto.assignedTo as string & IsUUID,
      assignedBy: dto.assignedBy as string & IsUUID,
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
