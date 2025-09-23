/**
 * DTOs for AG Grid search operations
 */

import { IsUUID } from "@/types/validations";
import { ItemStatus } from "@/db/client/enums";

// AG Grid filter model types
export interface ColumnFilter {
  filterType: string;
  type: string;
  filter?: string | number | Date;
  filterTo?: string | number | Date;
  dateFrom?: string;
  dateTo?: string;
  values?: string[];
}

export interface FilterModel {
  [columnId: string]: ColumnFilter;
}

export interface SortModel {
  colId: string;
  sort: 'asc' | 'desc';
}

// AG Grid request DTO
export interface GridSearchRequestDto {
  projectId: string & IsUUID;

  // AG Grid specific parameters
  startRow: number;
  endRow: number;
  rowGroupCols?: string[];
  valueCols?: string[];
  pivotCols?: string[];
  pivotMode?: boolean;
  groupKeys?: string[];
  filterModel?: FilterModel;
  sortModel?: SortModel[];

  // Additional search parameters
  searchText?: string;
  globalFilter?: string;
}

// Internal filter interface for repository
export interface GridSearchFilters {
  organizationId: string;
  projectId: string;
  status?: ItemStatus | ItemStatus[];
  assignedTo?: string | string[];
  assignedBy?: string | string[];
  lastUpdatedBy?: string | string[];
  searchText?: string;
  globalFilter?: string;
  createdAtFrom?: Date;
  createdAtTo?: Date;
  updatedAtFrom?: Date;
  updatedAtTo?: Date;
  displayIdFrom?: number;
  displayIdTo?: number;

  // Pagination
  startRow: number;
  endRow: number;

  // Sorting
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
}

// AG Grid response DTO
export interface GridSearchResponseDto {
  rowData: ItemGridRowDto[];
  lastRow: number; // -1 if more data available, otherwise the last row index
}

// Item row data for AG Grid
export interface ItemGridRowDto {
  id: string & IsUUID;
  organizationId: string & IsUUID;
  displayId: number;
  projectId: string & IsUUID;
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
  lastUpdatedBy: string & IsUUID;
  status: ItemStatus;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;

  // Additional computed fields for grid display
  assignedToName?: string;
  assignedByName?: string;
  lastUpdatedByName?: string;
  statusDisplay?: string;

  // Related data counts
  reviewCount?: number;
  documentCount?: number;
  tagCount?: number;

  // Resolved entity data
  itemReviews?: Array<{
    id: string;
    status: string;
    createdAt: Date;
  }>;
  documents?: Array<{
    id: string;
    versionNumber: number;
    documentName: string;
  }>;
  fieldExtractions?: Array<{
    id: string;
    status: string;
    extractionStatus?: string;
  }>;
}

// Pagination result interface
export interface GridSearchPaginated {
  items: ItemGridRowDto[];
  totalRows: number;
  hasMore: boolean;
  startRow: number;
  endRow: number;
}