import { Item, CreateItemInput, UpdateItemInput } from "../../entities/item.entity";

/**
 * Repository interface for Item entity
 * Defines methods for interacting with item data storage
 */
export interface ItemRepository {
  // CRUD operations
  create(data: CreateItemInput): Promise<Item>;
  findById(id: string, tenantId: string): Promise<Item | null>;
  findByDisplayId(projectId: string, displayId: number, tenantId: string): Promise<Item | null>;
  findAll(filters?: ItemFilters): Promise<ItemPaginated>;
  update(id: string, data: UpdateItemInput, tenantId: string): Promise<Item>;
  delete(id: string, tenantId: string): Promise<void>;
  
  // Specialized operations
  findByProjectId(projectId: string, filters?: ItemFilters): Promise<ItemPaginated>;
  findByAutomationId(automationId: string, tenantId: string): Promise<Item | null>;
  findNextItem(filters: NextItemFilters): Promise<Item | null>;
  assignItem(id: string, assignedTo: string, assignedBy: string, tenantId?: string): Promise<Item>;
  lockItem(id: string, lockedBy: string, tenantId: string): Promise<Item>;
  unlockItem(id: string, tenantId?: string): Promise<Item>;
}

// Pagination and filtering interfaces
export interface ItemFilters {
  tenantId?: string;
  projectId?: string;
  statusId?: number;
  assignedTo?: string;
  locked?: boolean;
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
  tenantId: string;
  projectId: string;
  itemId?: string; // Optional specific item ID
  clientId?: string; // Optional client ID filter
  tagsInclude?: string[];
  tagsExclude?: string[];
  statusIds: number[]; // Array of allowed status IDs (queued, deferred, retrying)
  lastUpdatedBy?: string; // User ID for locking the item
}