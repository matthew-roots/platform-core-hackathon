import { Item } from "@/work-item/domain/entities/item.entity";
import { ItemResponseDto } from "@/work-item/application/dtos/item.dto";

/**
 * Response mappers for converting domain entities to DTOs
 */
export class ItemResponseMapper {
  /**
   * Map Item domain entity to ItemResponseDto
   */
  static toResponseDto(item: Item): ItemResponseDto {
    return {
      id: item.id,
      tenantId: item.tenantId,
      orgId: item.orgId,
      displayId: item.displayId,
      projectId: item.projectId,
      assignedTo: item.assignedTo,
      assignedBy: item.assignedBy,
      lastUpdatedBy: item.lastUpdatedBy,
      status: item.status,
      deletedAt: item.deletedAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  /**
   * Map array of Item domain entities to array of ItemResponseDto
   */
  static toResponseDtoArray(items: Item[]): ItemResponseDto[] {
    return items.map(item => this.toResponseDto(item));
  }
}