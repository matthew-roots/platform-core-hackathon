import { Item, CreateItemInput, UpdateItemInput } from "../entities/item.entity";
import { ItemRepository, ItemFilters, ItemPaginated, NextItemFilters } from "../ports/repositories/item.repository";
import { WorkItemStatus, getWorkItemStatusName } from "../../../_shared/constants";
import log from "encore.dev/log";

/**
 * Item service contains core business logic for working with items
 */
export class ItemService {
  constructor(
    private itemRepository: ItemRepository
  ) {}

  /**
   * Create a new item
   */
  async createItem(data: CreateItemInput): Promise<Item> {
    // Set default values if not provided
    const itemData: CreateItemInput = {
      ...data,
      assignedTo: data.assignedTo || data.assignedBy || '',
      assignedBy: data.assignedBy || '',
      priority: data.priority || 0,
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
  async findItemByDisplayId(projectId: string, displayId: number, tenantId: string): Promise<Item | null> {
    return this.itemRepository.findByDisplayId(projectId, displayId, tenantId);
  }

  async findItemByAutomationId(automationId: string, tenantId: string): Promise<Item | null> {
    return this.itemRepository.findByAutomationId(automationId, tenantId);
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
  async listItemsByProject(projectId: string, filters?: ItemFilters): Promise<ItemPaginated> {
    return this.itemRepository.findByProjectId(projectId, filters);
  }
  
  /**
   * Update an existing item
   */
  async updateItem(id: string, tenantId: string, data: UpdateItemInput): Promise<Item> {
    // Ensure the item exists
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }
    
    // Update the item
    const updatedItem = await this.itemRepository.update(id, {
      ...data,
      lastUpdatedBy: data.lastUpdatedBy || existingItem.lastUpdatedBy,
    }, existingItem.tenantId);
    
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
    log.info("ITEM SERVICE FIND RESULT", { found: existingItem ? 'found' : 'not found' });
    
    if (!existingItem) {
      log.error("ITEM SERVICE ITEM NOT FOUND");
      throw new Error(`Item with ID ${id} not found`);
    }
    
    log.info("ITEM SERVICE CALLING REPOSITORY DELETE");
    // Use the authenticated user's tenantId consistently
    await this.itemRepository.delete(id, tenantId);
    log.info("ITEM SERVICE DELETE SUCCESS");
  }
  
  /**
   * Assign an item to a user
   */
  async assignItem(id: string, assignedTo: string, assignedBy: string, tenantId: string): Promise<Item> {
    // Get the item first to ensure it exists and to get tenant ID if not provided
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }
    
    const item = await this.itemRepository.assignItem(id, assignedTo, assignedBy, existingItem.tenantId);
    
    return item;
  }
  
  /**
   * Lock an item to prevent concurrent edits
   */
  async lockItem(id: string, lockedBy: string, tenantId: string): Promise<Item> {
    // Get the item first to ensure it exists and to get tenant ID if not provided
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }
    
    return this.itemRepository.lockItem(id, lockedBy, existingItem.tenantId);
  }
  
  /**
   * Unlock an item
   */
  async unlockItem(id: string, tenantId: string): Promise<Item> {
    // Get the item first to ensure it exists and to get tenant ID if not provided
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    return this.itemRepository.unlockItem(id, existingItem.tenantId);
  }

  /**
   * Find the next available item based on queue criteria
   */
  async findNextItem(filters: NextItemFilters): Promise<Item | null> {
    return this.itemRepository.findNextItem(filters);
  }

  /**
   * Lock an item and update its status to IN_PROGRESS
   * This is typically called when getting the next item from a queue
   * Now handles pre-locked items from atomic find-and-lock
   */
  async lockAndProgressItem(id: string, lastUpdatedBy: string, tenantId: string): Promise<Item> {
    const existingItem = await this.findItemById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }

    const updateData: UpdateItemInput = {
      locked: true,
      lockedBy: lastUpdatedBy,
      statusId: WorkItemStatus.IN_PROGRESS,
      statusName: getWorkItemStatusName(WorkItemStatus.IN_PROGRESS),
      lastUpdatedBy
    };

    const updatedItem = await this.updateItem(id, tenantId, updateData);

    return updatedItem;
  }
}