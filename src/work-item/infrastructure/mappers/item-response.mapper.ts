import { Item } from "../../domain/entities/item.entity";
import { ItemPaginated } from "../../domain/ports/repositories/item.repository";
import { ItemResponseDto, ItemsListResponseDto, NextItemResponseDto } from "../../application/dtos/item.dto";
import { formatSingleResponse, formatListResponse, ApiSingleResponse, ApiListResponse, PaginatedListResponse } from "../../../_shared/responses";

/**
 * Response mappers for converting domain entities to OpenAPI-compliant DTOs
 */
export class ItemResponseMapper {
  /**
   * Map domain Item entity to response DTO
   */
  static toDto(item: Item): ItemResponseDto {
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
      nextReviewDate: item.nextReviewDate,
      deletedAt: item.deletedAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    };
  }

  /**
   * Map domain Item entity to NextItemResponseDto with previous status
   */
  static toNextItemDto(item: Item, previousStatus: number): NextItemResponseDto {
    return {
      ...this.toDto(item),
      previousStatus
    };
  }

  /**
   * Map domain Item entity to OpenAPI single response format for next item
   */
  static toNextItemSingleResponse(item: Item, previousStatus: number): ApiSingleResponse<NextItemResponseDto> {
    const itemDto = this.toDto(item);
    const nextItemDto: NextItemResponseDto = {
      ...itemDto,
      previousStatus
    };
    return formatSingleResponse(nextItemDto);
  }

  /**
   * Map domain Item entity to OpenAPI single response format
   */
  static toSingleResponse(item: Item): ApiSingleResponse<ItemResponseDto> {
    return formatSingleResponse(this.toDto(item));
  }

  /**
   * Map domain ItemPaginated to OpenAPI list response format
   */
  static toListResponse(
    paginatedItems: ItemPaginated,
    baseUrl?: string,
    path?: string
  ): ApiListResponse<ItemResponseDto> {
    const itemDtos = paginatedItems.items.map(item => this.toDto(item));
    
    return formatListResponse(
      itemDtos,
      paginatedItems.total,
      paginatedItems.page,
      paginatedItems.limit,
      baseUrl,
      path
    );
  }

  /**
   * Map domain ItemPaginated to PaginatedListResponse format
   */
  static toPaginatedResponse(paginatedItems: ItemPaginated): PaginatedListResponse<ItemResponseDto> {
    const itemDtos = paginatedItems.items.map(item => this.toDto(item));
    
    return {
      data: itemDtos,
      meta: {
        total: paginatedItems.total,
        perPage: paginatedItems.limit,
        page: paginatedItems.page,
      },
      links: {
        // Links can be populated by higher-level logic if needed
        next: undefined,
        prev: undefined,
      },
    };
  }

  /**
   * Map domain ItemPaginated to legacy ItemsListResponseDto format
   * (for backward compatibility with existing endpoints)
   */
  static toLegacyListResponse(paginatedItems: ItemPaginated): ItemsListResponseDto {
    return {
      items: paginatedItems.items.map(item => this.toDto(item)),
      total: paginatedItems.total,
      page: paginatedItems.page,
      limit: paginatedItems.limit,
      hasMore: paginatedItems.hasMore
    };
  }
}