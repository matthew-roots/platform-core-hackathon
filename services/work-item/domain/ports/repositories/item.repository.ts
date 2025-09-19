import {
  Item,
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";

/**
 * Repository interface for Item entity
 * Defines methods for interacting with item data storage
 */
export interface ItemRepository {
  // CRUD operations
  create(data: CreateItemInput): Promise<Item>;
  findById(id: string, organizationId: string): Promise<Item | null>;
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
  findByAutomationId(
    automationId: string,
    organizationId: string,
  ): Promise<Item | null>;
  findNextItem(filters: NextItemFilters): Promise<Item | null>;
  assignItem(
    id: string,
    assignedTo: string,
    assignedBy: string,
    organizationId?: string,
  ): Promise<Item>;
  lockItem(id: string, lockedBy: string, organizationId: string): Promise<Item>;
  unlockItem(id: string, organizationId?: string): Promise<Item>;

  // Repository capabilities
  getCapabilities(): ItemRepositoryCapabilities;

  // Alternative method for when repository doesn't support advanced filtering
  findCandidateItems(
    filters: Omit<NextItemFilters, "tagsInclude" | "tagsExclude">,
  ): Promise<Item[]>;

  // Atomic locking method for use by domain service
  atomicLockItem(
    itemId: string,
    organizationId: string,
    lockedBy: string,
  ): Promise<Item | null>;
}

// Pagination and filtering interfaces
export interface ItemFilters {
  organizationId?: string;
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
  organizationId: string;
  projectId: string;
  itemId?: string; // Optional specific item ID
  clientId?: string; // Optional client ID filter
  tagsInclude?: string[];
  tagsExclude?: string[];
  statusIds: number[]; // Array of allowed status IDs (queued, deferred, retrying)
  lastUpdatedBy?: string; // User ID for locking the item
}

export interface ItemRepositoryCapabilities {
  supportsAdvancedTagFiltering: boolean;
  supportsArrayContains: boolean;
  supportsSubqueries: boolean;
  supportsHierarchicalPartitionKeys: boolean;
}
