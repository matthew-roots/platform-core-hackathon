import { api, APIError, ErrCode } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { prisma } from "../../database";
import { ItemService } from "../../domain/services/item.service";
import { PrismaItemRepository } from "../adapters/repositories/prisma-item.repository";
import { AzureEventHubAdapter } from "../adapters/events/azure-event-hub.adapter";
import { CreateItemUseCase } from "../../application/use-cases/items/create-item.usecase";
import { GetItemUseCase } from "../../application/use-cases/items/get-item.usecase";
import { ListItemsUseCase } from "../../application/use-cases/items/list-items.usecase";
import { UpdateItemUseCase } from "../../application/use-cases/items/update-item.usecase";
import { DeleteItemUseCase } from "../../application/use-cases/items/delete-item.usecase";
import { CreateItemRequestDto, GetItemsRequestDto, UpdateItemRequestDto, ItemResponseDto, ItemsListResponseDto } from "../../application/dtos/item.dto";

// Set up dependencies using the hexagonal architecture pattern
const itemRepository = new PrismaItemRepository(prisma);
const eventsService = new AzureEventHubAdapter();
const itemService = new ItemService(itemRepository, eventsService);

// Initialize use cases
const createItemUseCase = new CreateItemUseCase(itemService);
const getItemUseCase = new GetItemUseCase(itemService);
const listItemsUseCase = new ListItemsUseCase(itemService);
const updateItemUseCase = new UpdateItemUseCase(itemService);
const deleteItemUseCase = new DeleteItemUseCase(itemService);

/**
 * Create a new item
 */
export const createItem = api<CreateItemRequestDto, ItemResponseDto>(
  { method: "POST", path: "/items", auth: true },
  async (params: CreateItemRequestDto): Promise<ItemResponseDto> => {
    try {
      const auth = getAuthData();
      console.log("asdsakldjaskldjkslajdklasjdklasjlkdjlk");
      // Note: We're not accessing auth data directly as we don't know what the token will contain
      return await createItemUseCase.execute({
        ...params,
        // Use the data provided in the request
        assignedBy: params.assignedBy,
      });
    } catch (err) {
      console.error("Error creating item:", err);
      throw new APIError(ErrCode.Internal, "Failed to create item");
    }
  }
);

/**
 * Get item by ID
 */
export const getItemById = api<{ id: string }, ItemResponseDto>(
  { method: "GET", path: "/items/:id", auth: true },
  async ({ id }: { id: string }): Promise<ItemResponseDto> => {
    try {
      // Auth check is handled by the auth: true flag
      return await getItemUseCase.executeById(id);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error getting item:", err);
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  }
);

/**
 * Get item by project ID and display ID
 */
export const getItemByDisplayId = api<{ projectId: string, displayId: number }, ItemResponseDto>(
  { method: "GET", path: "/projects/:projectId/items/:displayId", auth: true },
  async ({ projectId, displayId }: { projectId: string, displayId: number }): Promise<ItemResponseDto> => {
    try {
      // Convert string displayId to bigint
      return await getItemUseCase.executeByDisplayId(projectId, displayId);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error getting item by display ID:", err);
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  }
);

/**
 * List items with filtering
 */
export const listItems = api<GetItemsRequestDto, ItemsListResponseDto>(
  { method: "GET", path: "/items", auth: true },
  async (params: GetItemsRequestDto): Promise<ItemsListResponseDto> => {
    try {
      // Use only the filters provided in the request
      return await listItemsUseCase.execute(params);
    } catch (err) {
      console.error("Error listing items:", err);
      throw new APIError(ErrCode.Internal, "Failed to list items");
    }
  }
);

/**
 * List items by project ID
 */
export const listItemsByProject = api<{ projectId: string } & GetItemsRequestDto, ItemsListResponseDto>(
  { method: "GET", path: "/projects/:projectId/items", auth: true },
  async (params: { projectId: string } & GetItemsRequestDto): Promise<ItemsListResponseDto> => {
    try {
      const { projectId, ...filters } = params;
      return await listItemsUseCase.executeByProject(projectId, filters);
    } catch (err) {
      console.error("Error listing project items:", err);
      throw new APIError(ErrCode.Internal, "Failed to list project items");
    }
  }
);

/**
 * Update item
 */
export const updateItem = api<{ id: string } & UpdateItemRequestDto, ItemResponseDto>(
  { method: "PUT", path: "/items/:id", auth: true },
  async (params: { id: string } & UpdateItemRequestDto): Promise<ItemResponseDto> => {
    try {
      const { id, ...updateData } = params;
      // Use only the data provided in the request
      return await updateItemUseCase.execute(id, updateData);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error updating item:", err);
      throw new APIError(ErrCode.Internal, "Failed to update item");
    }
  }
);

/**
 * Delete item
 */
export const deleteItem = api<{ id: string }, void>(
  { method: "DELETE", path: "/items/:id", auth: true },
  async ({ id }: { id: string }): Promise<void> => {
    try {
      await deleteItemUseCase.execute(id);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error deleting item:", err);
      throw new APIError(ErrCode.Internal, "Failed to delete item");
    }
  }
);

/**
 * Get all items in the database without requiring authentication
 * This endpoint returns all items without pagination or filtering
 */
export const getAllItems = api<{}, ItemsListResponseDto>(
  { method: "GET", path: "/public/items", expose: true },
  async (): Promise<ItemsListResponseDto> => {
    try {
      console.log("getAllItems endpoint called");
      
      // Debug: Check if we can access the database directly
      const itemCount = await prisma.item.count();
      console.log(`Direct database check - Total items in database: ${itemCount}`);
      
      // List some details about recent items to verify what's in the DB
      if (itemCount > 0) {
        const sampleItems = await prisma.item.findMany({
          take: 3,
          orderBy: { createdAt: 'desc' }
        });
        console.log(`Sample items: ${sampleItems.map(item => item.id).join(', ')}`);
      }
      
      // Call the list items use case with default settings
      // Passing empty object will use default pagination and no filters
      const result = await listItemsUseCase.execute({});
      
      console.log(`Items found through use case: ${result.items.length}, total: ${result.total}`);
      
      return result;
    } catch (err) {
      console.error("Error getting all items:", err);
      throw new APIError(ErrCode.Internal, "Failed to retrieve items");
    }
  }
);