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
import { ItemNotFoundError } from "@/work-item/domain/errors";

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
   * Find item by ID with full nested data (documents, reviews, assigned user)
   */
  async findItemByIdWithFullData(
    id: string,
    organizationId: string,
  ): Promise<Item | null> {
    return this.itemRepository.findByIdWithFullData(id, organizationId);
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
   * List items for a specific project with full nested data
   */
  async listItemsByProjectWithFullData(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated> {
    return this.itemRepository.findByProjectIdWithFullData(projectId, filters);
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
}
