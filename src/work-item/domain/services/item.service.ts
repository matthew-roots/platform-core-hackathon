import { Item, CreateItemInput, UpdateItemInput } from "../entities/item.entity";
import { ItemRepository, ItemFilters, ItemPaginated } from "../ports/repositories/item.repository";
import { EventsService, EventType } from "../ports/services/events.service";

/**
 * Item service contains core business logic for working with items
 */
export class ItemService {
  constructor(
    private itemRepository: ItemRepository,
    private eventsService?: EventsService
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
    
    // Publish event if events service is available
    // if (this.eventsService) {
    //   await this.eventsService.publishEvent(EventType.ITEM_CREATED, item);
    // }
    
    return item;
  }
  
  /**
   * Find item by ID
   */
  async findItemById(id: string, tenantId?: string): Promise<Item | null> {
    return this.itemRepository.findById(id, tenantId);
  }
  
  /**
   * Find item by project ID and display ID
   */
  async findItemByDisplayId(projectId: string, displayId: number): Promise<Item | null> {
    return this.itemRepository.findByDisplayId(projectId, displayId);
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
  async updateItem(id: string, data: UpdateItemInput, tenantId?: string): Promise<Item> {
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
    
    // Publish event if events service is available
    if (this.eventsService) {
      await this.eventsService.publishEvent(EventType.ITEM_UPDATED, updatedItem);
      
      // If status changed, publish additional event
      if (data.statusId && data.statusId !== existingItem.statusId) {
        await this.eventsService.publishEvent(EventType.ITEM_STATUS_CHANGED, {
          itemId: id,
          tenantId: existingItem.tenantId, 
          oldStatusId: existingItem.statusId,
          newStatusId: data.statusId,
        });
      }
    }
    
    return updatedItem;
  }
  
  /**
   * Delete an item
   */
  async deleteItem(id: string, tenantId?: string): Promise<void> {
    // Ensure the item exists
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }
    
    await this.itemRepository.delete(id, existingItem.tenantId);
    
    // Publish event if events service is available
    if (this.eventsService) {
      await this.eventsService.publishEvent(EventType.ITEM_DELETED, { 
        id, 
        tenantId: existingItem.tenantId 
      });
    }
  }
  
  /**
   * Assign an item to a user
   */
  async assignItem(id: string, assignedTo: string, assignedBy: string, tenantId?: string): Promise<Item> {
    // Get the item first to ensure it exists and to get tenant ID if not provided
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }
    
    const item = await this.itemRepository.assignItem(id, assignedTo, assignedBy, existingItem.tenantId);
    
    // Publish event if events service is available
    if (this.eventsService) {
      await this.eventsService.publishEvent(EventType.ITEM_ASSIGNED, {
        itemId: id,
        tenantId: existingItem.tenantId,
        assignedTo,
        assignedBy,
      });
    }
    
    return item;
  }
  
  /**
   * Lock an item to prevent concurrent edits
   */
  async lockItem(id: string, lockedBy: string, tenantId?: string): Promise<Item> {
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
  async unlockItem(id: string, tenantId?: string): Promise<Item> {
    // Get the item first to ensure it exists and to get tenant ID if not provided
    const existingItem = await this.itemRepository.findById(id, tenantId);
    if (!existingItem) {
      throw new Error(`Item with ID ${id} not found`);
    }
    
    return this.itemRepository.unlockItem(id, existingItem.tenantId);
  }
}