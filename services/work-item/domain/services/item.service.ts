import log from "encore.dev/log";
import {
  Item,
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import {
  ItemRepository,
  ItemFilters,
  ItemPaginated,
} from "@/work-item/domain/ports/repositories/item.repository";
import {
  ItemNotFoundError,
} from "@/work-item/domain/errors";


/**
 * Item service contains core business logic for working with items
 */
export class ItemService {
  constructor(private itemRepository: ItemRepository) { }

  /**
   * Create a new item
   */
  async createItem(data: CreateItemInput): Promise<Item> {
    // Set default values if not provided
    const itemData: CreateItemInput = {
      ...data,
      assignedTo: data.assignedTo || data.assignedBy || "",
      assignedBy: data.assignedBy || "",
    };

    const item = await this.itemRepository.create(itemData);

    return item;
  }

  /**
   * Find item by ID
   */
  async findItemById(id: string, tenantId: string): Promise<Item | null> {
    return this.itemRepository.findById(id, tenantId);
  }

  /**
   * Find item by project ID and display ID
   */
  async findItemByDisplayId(
    projectId: string,
    displayId: number,
    tenantId: string,
  ): Promise<Item | null> {
    return this.itemRepository.findByDisplayId(projectId, displayId, tenantId);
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
    tenantId: string,
    data: UpdateItemInput,
  ): Promise<Item> {
    // Ensure the item exists
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, tenantId);
    }

    // Update the item
    const updatedItem = await this.itemRepository.update(
      id,
      {
        ...data,
        lastUpdatedBy: data.lastUpdatedBy || existingItem.lastUpdatedBy,
      },
      existingItem.tenantId,
    );

    return updatedItem;
  }

  /**
   * Delete an item
   */
  async deleteItem(id: string, tenantId: string): Promise<void> {
    log.info("ITEM SERVICE DELETE CALLED", { id, tenantId });

    // Ensure the item exists
    log.info("ITEM SERVICE LOOKING FOR ITEM");
    const existingItem = await this.itemRepository.findById(id, tenantId);
    log.info("ITEM SERVICE FIND RESULT", {
      found: existingItem ? "found" : "not found",
    });

    if (!existingItem) {
      log.error("ITEM SERVICE ITEM NOT FOUND");
      throw new ItemNotFoundError(id, tenantId);
    }

    log.info("ITEM SERVICE CALLING REPOSITORY DELETE");
    // Use the authenticated user's tenantId consistently
    await this.itemRepository.delete(id, tenantId);
    log.info("ITEM SERVICE DELETE SUCCESS");
  }

  /**
   * Assign an item to a user
   */
  async assignItem(
    id: string,
    assignedTo: string,
    assignedBy: string,
    tenantId: string,
  ): Promise<Item> {
    // Get the item first to ensure it exists and to get tenant ID if not provided
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new ItemNotFoundError(id, tenantId);
    }

    const item = await this.itemRepository.assignItem(
      id,
      assignedTo,
      assignedBy,
      existingItem.tenantId,
    );

    return item;
  }
}
