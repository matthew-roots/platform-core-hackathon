import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import {
  GridSearchRequestDto,
  GridSearchResponseDto,
  GridSearchFilters,
  FilterModel,
  SortModel,
  ColumnFilter,
} from "@/work-item/application/dtos/grid-search.dto";
import { ItemStatus } from "@/db/client/enums";

/**
 * Use case for searching items with AG Grid compatible filtering, sorting, and pagination
 */
export class GridSearchItemsUseCase {
  constructor(private itemRepository: ItemRepository) {}

  /**
   * Execute grid search with AG Grid parameters
   */
  async execute(
    request: GridSearchRequestDto,
    organizationId: string,
  ): Promise<GridSearchResponseDto> {
    // Convert AG Grid request to repository filters
    const filters = this.convertToRepositoryFilters(request, organizationId);

    // Execute search
    const result = await this.itemRepository.searchItemsForGrid(filters);

    // Convert to AG Grid response format
    return {
      rowData: result.items,
      lastRow: result.hasMore ? -1 : result.endRow,
    };
  }

  /**
   * Convert AG Grid request parameters to repository filter format
   */
  private convertToRepositoryFilters(
    request: GridSearchRequestDto,
    organizationId: string,
  ): GridSearchFilters {
    const filters: GridSearchFilters = {
      organizationId,
      projectId: request.projectId,
      startRow: request.startRow,
      endRow: request.endRow,
      searchText: request.searchText,
      globalFilter: request.globalFilter,
    };

    // Process sort model
    if (request.sortModel && request.sortModel.length > 0) {
      const primarySort = request.sortModel[0];
      filters.sortField = primarySort.colId;
      filters.sortDirection = primarySort.sort;
    }

    // Process filter model
    if (request.filterModel) {
      this.applyFilterModel(request.filterModel, filters);
    }

    return filters;
  }

  /**
   * Apply AG Grid filter model to repository filters
   */
  private applyFilterModel(filterModel: FilterModel, filters: GridSearchFilters): void {
    Object.entries(filterModel).forEach(([columnId, columnFilter]) => {
      switch (columnId) {
        case 'status':
          filters.status = this.parseStatusFilter(columnFilter);
          break;

        case 'assignedTo':
          filters.assignedTo = this.parseStringFilter(columnFilter);
          break;

        case 'assignedBy':
          filters.assignedBy = this.parseStringFilter(columnFilter);
          break;

        case 'lastUpdatedBy':
          filters.lastUpdatedBy = this.parseStringFilter(columnFilter);
          break;

        case 'displayId':
          this.parseNumberRangeFilter(columnFilter, filters, 'displayId');
          break;

        case 'createdAt':
          this.parseDateRangeFilter(columnFilter, filters, 'createdAt');
          break;

        case 'updatedAt':
          this.parseDateRangeFilter(columnFilter, filters, 'updatedAt');
          break;

        // Add more column filters as needed
      }
    });
  }

  /**
   * Parse status filter (can be single value or set of values)
   */
  private parseStatusFilter(filter: ColumnFilter): ItemStatus | ItemStatus[] {
    if (filter.filterType === 'set' && filter.values) {
      return filter.values as ItemStatus[];
    }
    if (filter.filter) {
      return filter.filter as ItemStatus;
    }
    throw new Error('Invalid status filter');
  }

  /**
   * Parse string filter (can be single value or set of values)
   */
  private parseStringFilter(filter: ColumnFilter): string | string[] {
    if (filter.filterType === 'set' && filter.values) {
      return filter.values;
    }
    if (filter.filter) {
      return filter.filter as string;
    }
    throw new Error('Invalid string filter');
  }

  /**
   * Parse number range filter for display ID
   */
  private parseNumberRangeFilter(
    filter: ColumnFilter,
    filters: GridSearchFilters,
    fieldPrefix: 'displayId',
  ): void {
    if (filter.filterType === 'number') {
      const fromField = `${fieldPrefix}From` as keyof GridSearchFilters;
      const toField = `${fieldPrefix}To` as keyof GridSearchFilters;

      switch (filter.type) {
        case 'equals':
          (filters as any)[fromField] = filter.filter as number;
          (filters as any)[toField] = filter.filter as number;
          break;
        case 'greaterThan':
          (filters as any)[fromField] = (filter.filter as number) + 1;
          break;
        case 'greaterThanOrEqual':
          (filters as any)[fromField] = filter.filter as number;
          break;
        case 'lessThan':
          (filters as any)[toField] = (filter.filter as number) - 1;
          break;
        case 'lessThanOrEqual':
          (filters as any)[toField] = filter.filter as number;
          break;
        case 'inRange':
          (filters as any)[fromField] = filter.filter as number;
          (filters as any)[toField] = filter.filterTo as number;
          break;
      }
    }
  }

  /**
   * Parse date range filter
   */
  private parseDateRangeFilter(
    filter: ColumnFilter,
    filters: GridSearchFilters,
    fieldPrefix: 'createdAt' | 'updatedAt',
  ): void {
    if (filter.filterType === 'date') {
      const fromField = `${fieldPrefix}From` as keyof GridSearchFilters;
      const toField = `${fieldPrefix}To` as keyof GridSearchFilters;

      if (filter.dateFrom) {
        (filters as any)[fromField] = new Date(filter.dateFrom);
      }
      if (filter.dateTo) {
        (filters as any)[toField] = new Date(filter.dateTo);
      }

      // Handle single date filters
      if (filter.filter && !filter.dateFrom && !filter.dateTo) {
        const date = new Date(filter.filter as string);
        switch (filter.type) {
          case 'equals':
            (filters as any)[fromField] = new Date(date.setHours(0, 0, 0, 0));
            (filters as any)[toField] = new Date(date.setHours(23, 59, 59, 999));
            break;
          case 'greaterThan':
          case 'greaterThanOrEqual':
            (filters as any)[fromField] = date;
            break;
          case 'lessThan':
          case 'lessThanOrEqual':
            (filters as any)[toField] = date;
            break;
        }
      }
    }
  }
}