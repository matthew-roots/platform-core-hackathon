import {
  Item,
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import { ItemStatus } from "@/db/client/enums";
import {
  GridSearchFilters,
  GridSearchPaginated,
} from "@/work-item/application/dtos/grid-search.dto";

/**
 * Repository interface for Item entity
 * Defines methods for interacting with item data storage
 */
export interface ItemRepository {
  // CRUD operations
  create(data: CreateItemInput): Promise<Item>;
  findById(id: string, organizationId: string): Promise<Item | null>;
  findByIdWithFullData(
    id: string,
    organizationId: string,
  ): Promise<Item | null>;
  findByDisplayId(
    projectId: string,
    displayId: number,
    organizationId: string,
  ): Promise<Item | null>;
  findAll(filters?: ItemFilters): Promise<ItemPaginated>;
  update(
    id: string,
    data: UpdateItemInput,
    organizationId: string,
  ): Promise<Item>;
  delete(id: string, organizationId: string): Promise<void>;

  // Specialized operations
  findByProjectId(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated>;
  findByProjectIdWithFullData(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated>;
  assignItem(
    id: string,
    assignedTo: string,
    assignedBy: string,
    organizationId?: string,
  ): Promise<Item>;

  // Grid search operations
  searchItemsForGrid(filters: GridSearchFilters): Promise<GridSearchPaginated>;
}

// Pagination and filtering interfaces
export interface ItemFilters {
  organizationId?: string;
  projectId?: string;
  status?: ItemStatus;
  assignedTo?: string;
  page?: number;
  limit?: number;
}

export interface ItemPaginated {
  items: Item[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface NextItemFilters {
  organizationId: string;
  projectId: string;
  itemId?: string; // Optional specific item ID
  tagsInclude?: string[];
  tagsExclude?: string[];
  statuses: ItemStatus[]; // Array of allowed statuses
  lastUpdatedBy?: string; // User ID for updating the item
}
