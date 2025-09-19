import log from "encore.dev/log";
import { WorkItemStatus } from "@roots-ai/platform-types/work-item-status";
import {
  Item,
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import {
  ItemRepository,
  ItemFilters,
  ItemPaginated,
  NextItemFilters,
} from "@/work-item/domain/ports/repositories/item.repository";
import { getWorkItemStatusName } from "@roots-ai/platform-libraries/utils/work-item";
import { TagFilteringService } from "./tag-filtering.service";
import {
  ItemNotFoundError,
  ConcurrencyError,
  RepositoryError,
} from "@/work-item/domain/errors";

// System user UUID for operations not performed by a specific user
const SYSTEM_USER_ID = "00000000-0000-7000-8000-000000000000";

/**
 * Item service contains core business logic for working with items
 */
export class ItemService {
  constructor(private itemRepository: ItemRepository) {}

  /**
   * Create a new item
   */
  async createItem(data: CreateItemInput): Promise<Item> {
    // Set default values if not provided
    const itemData: CreateItemInput = {
      ...data,
      assignedTo: data.assignedTo || data.assignedBy || "",
      assignedBy: data.assignedBy || "",
      priority: data.priority || 0,
    };

    const item = await this.itemRepository.create(itemData);

    return item;
  }

  /**
   * Find item by ID
   */
  async findItemById(id: string, organizationId: string): Promise<Item | null> {
    return this.itemRepository.findById(id, organizationId);
  }

  /**
   * Find item by project ID and display ID
   */
  async findItemByDisplayId(
    projectId: string,
    displayId: number,
    organizationId: string,
  ): Promise<Item | null> {
    return this.itemRepository.findByDisplayId(
      projectId,
      displayId,
      organizationId,
    );
  }

  async findItemByAutomationId(
    automationId: string,
    organizationId: string,
  ): Promise<Item | null> {
    return this.itemRepository.findByAutomationId(automationId, organizationId);
  }

  /**
   * List items with optional filtering and pagination
   */
  async listItems(filters?: ItemFilters): Promise<ItemPaginated> {
    return this.itemRepository.findAll(filters);
  }

  /**
   * List items for a specific project
   */
  async listItemsByProject(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated> {
    return this.itemRepository.findByProjectId(projectId, filters);
  }

  /**
   * Update an existing item
   */
  async updateItem(
    id: string,
    organizationId: string,
    data: UpdateItemInput,
  ): Promise<Item> {
    // Ensure the item exists
    const existingItem = await this.itemRepository.findById(id, organizationId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, organizationId);
    }

    // Update the item
    const updatedItem = await this.itemRepository.update(
      id,
      {
        ...data,
        lastUpdatedBy: data.lastUpdatedBy || existingItem.lastUpdatedBy,
      },
      existingItem.organizationId,
    );

    return updatedItem;
  }

  /**
   * Delete an item
   */
  async deleteItem(id: string, organizationId: string): Promise<void> {
    log.info("ITEM SERVICE DELETE CALLED", { id, organizationId });

    // Ensure the item exists
    log.info("ITEM SERVICE LOOKING FOR ITEM");
    const existingItem = await this.itemRepository.findById(id, organizationId);
    log.info("ITEM SERVICE FIND RESULT", {
      found: existingItem ? "found" : "not found",
    });

    if (!existingItem) {
      log.error("ITEM SERVICE ITEM NOT FOUND");
      throw new ItemNotFoundError(id, organizationId);
    }

    log.info("ITEM SERVICE CALLING REPOSITORY DELETE");
    // Use the authenticated user's organizationId consistently
    await this.itemRepository.delete(id, organizationId);
    log.info("ITEM SERVICE DELETE SUCCESS");
  }

  /**
   * Assign an item to a user
   */
  async assignItem(
    id: string,
    assignedTo: string,
    assignedBy: string,
    organizationId: string,
  ): Promise<Item> {
    // Get the item first to ensure it exists and to get organization ID if not provided
    const existingItem = await this.itemRepository.findById(id, organizationId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, organizationId);
    }

    const item = await this.itemRepository.assignItem(
      id,
      assignedTo,
      assignedBy,
      existingItem.organizationId,
    );

    return item;
  }

  /**
   * Lock an item to prevent concurrent edits
   */
  async lockItem(
    id: string,
    lockedBy: string,
    organizationId: string,
  ): Promise<Item> {
    // Get the item first to ensure it exists and to get organization ID if not provided
    const existingItem = await this.itemRepository.findById(id, organizationId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, organizationId);
    }

    return this.itemRepository.lockItem(
      id,
      lockedBy,
      existingItem.organizationId,
    );
  }

  /**
   * Unlock an item
   */
  async unlockItem(id: string, organizationId: string): Promise<Item> {
    // Get the item first to ensure it exists and to get organization ID if not provided
    const existingItem = await this.itemRepository.findById(id, organizationId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, organizationId);
    }

    return this.itemRepository.unlockItem(id, existingItem.organizationId);
  }

  /**
   * Find the next available item based on queue criteria
   * Uses repository capabilities to determine the best approach
   */
  async findNextItem(filters: NextItemFilters): Promise<Item | null> {
    const capabilities = this.itemRepository.getCapabilities();

    // If repository supports advanced tag filtering, use it directly
    if (capabilities.supportsAdvancedTagFiltering) {
      return this.itemRepository.findNextItem(filters);
    }

    // Otherwise, use application-level filtering
    return this.findNextItemWithApplicationFiltering(filters);
  }

  /**
   * Find next item using application-level filtering
   * Used when repository doesn't support advanced tag filtering
   */
  private async findNextItemWithApplicationFiltering(
    filters: NextItemFilters,
  ): Promise<Item | null> {
    const maxRetries = 3;

    for (let retryCount = 0; retryCount < maxRetries; retryCount++) {
      try {
        // Get candidate items without tag filtering
        const candidateItems = await this.itemRepository.findCandidateItems({
          organizationId: filters.organizationId,
          projectId: filters.projectId,
          itemId: filters.itemId,
          clientId: filters.clientId,
          statusIds: filters.statusIds,
          lastUpdatedBy: filters.lastUpdatedBy,
        });

        if (candidateItems.length === 0) {
          log.debug("No candidate items found");
          return null;
        }

        // Apply tag filtering in domain layer
        const filteredItems = TagFilteringService.filterItemsByTags(
          candidateItems,
          filters,
        );

        if (filteredItems.length === 0) {
          log.debug("No items found after tag filtering");
          return null;
        }

        // Sort by business rules
        const sortedItems =
          TagFilteringService.sortItemsByPriority(filteredItems);

        // Try to atomically lock the highest priority item
        // We need to use the atomic locking mechanism from the repository
        for (const item of sortedItems) {
          try {
            // Check if item is still available and try to lock it atomically
            const currentItem = await this.itemRepository.findById(
              item.id,
              item.organizationId,
            );
            if (!currentItem || currentItem.locked) {
              log.debug(
                `Item ${item.id} is no longer available or already locked`,
              );
              continue;
            }

            // Use the atomic locking mechanism
            const lockedItem = await this.itemRepository.atomicLockItem(
              item.id,
              filters.organizationId,
              filters.lastUpdatedBy || SYSTEM_USER_ID,
            );

            if (lockedItem) {
              log.debug(`Successfully locked item ${item.id}`);
              return lockedItem;
            }
          } catch (error: any) {
            if (
              error.message.includes("already locked") ||
              error.message.includes("modified") ||
              error.message.includes("412")
            ) {
              log.debug(
                `Item ${item.id} was already locked by another process`,
              );
              continue;
            }
            // Re-throw as domain error
            if (error instanceof ConcurrencyError) {
              throw error;
            }
            throw new RepositoryError("atomicLockItem", error);
          }
        }

        // All items were locked, retry with delay
        if (retryCount < maxRetries - 1) {
          log.debug(
            `Retry ${retryCount + 1}/${maxRetries} - all items were locked`,
          );
          await new Promise((resolve) =>
            setTimeout(resolve, 100 * (retryCount + 1)),
          );
        }
      } catch (error) {
        log.error("Error in findNextItemWithApplicationFiltering:", {
          error,
          filters,
        });
        throw error;
      }
    }

    log.debug("No available items found after retries");
    return null;
  }

  /**
   * Lock an item and update its status to IN_PROGRESS
   * This is typically called when getting the next item from a queue
   * Now handles pre-locked items from atomic find-and-lock
   */
  async lockAndProgressItem(
    id: string,
    lastUpdatedBy: string,
    organizationId: string,
  ): Promise<Item> {
    const existingItem = await this.findItemById(id, organizationId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, organizationId);
    }

    const updateData: UpdateItemInput = {
      locked: true,
      lockedBy: lastUpdatedBy,
      statusId: WorkItemStatus.IN_PROGRESS,
      statusName: getWorkItemStatusName(WorkItemStatus.IN_PROGRESS),
      lastUpdatedBy,
    };

    const updatedItem = await this.updateItem(id, organizationId, updateData);

    return updatedItem;
  }
}
