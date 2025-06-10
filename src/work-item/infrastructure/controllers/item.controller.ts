import { api, APIError, ErrCode } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { ItemService } from "../../domain/services/item.service";
import { CosmosItemRepository } from "../adapters/repositories/cosmos-item.repository";
import { CreateItemUseCase } from "../../application/use-cases/items/create-item.usecase";
import { GetItemUseCase } from "../../application/use-cases/items/get-item.usecase";
import { UpdateItemUseCase } from "../../application/use-cases/items/update-item.usecase";
import { DeleteItemUseCase } from "../../application/use-cases/items/delete-item.usecase";
import { ListItemsUseCase } from "../../application/use-cases/items/list-items.usecase";
import { GetNextItemUseCase } from "../../application/use-cases/items/get-next-item.usecase";
import { CreateItemRequestDto, GetItemsRequestDto, UpdateItemRequestDto, GetNextItemRequestDto, ItemResponseDto, ItemsListResponseDto, NextItemResponseDto } from "../../application/dtos/item.dto";
import { ItemRequestMapper } from "../mappers/item-request.mapper";
import { ItemResponseMapper } from "../mappers/item-response.mapper";
import { SingleResponse, PaginatedListResponse  } from "../../../_shared/responses";
import { IsUUID } from "../../../_shared/validations";
import { getCosmosConfig } from "../config/cosmos.config";

// Set up dependencies using the hexagonal architecture pattern
const { client, databaseId } = getCosmosConfig();
const itemRepository = new CosmosItemRepository(client, databaseId); // Use CosmosDB repository with configuration
const itemService = new ItemService(itemRepository);

// Initialize use cases
const createItemUseCase = new CreateItemUseCase(itemService);
const getItemUseCase = new GetItemUseCase(itemService);
const updateItemUseCase = new UpdateItemUseCase(itemService);
const deleteItemUseCase = new DeleteItemUseCase(itemService);
const listItemsUseCase = new ListItemsUseCase(itemService);
const getNextItemUseCase = new GetNextItemUseCase(itemService);

/**
 * Create a new item
 */
export const createItem = api<CreateItemRequestDto, SingleResponse<ItemResponseDto>>(
  { method: "POST", path: "/items", auth: true },
  async (params: CreateItemRequestDto): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getAuthData();
      const createInput = ItemRequestMapper.toCreateInput(params, auth.tenantId);
      const item = await createItemUseCase.execute(createInput);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      console.error("Error creating item:", err);
      throw new APIError(ErrCode.Internal, "Failed to create item");
    }
  }
);

/**
 * Get item by ID
 */
export const getItemById = api<{ id: string & IsUUID }, SingleResponse<ItemResponseDto>>(
  { method: "GET", path: "/items/:id", auth: true },
  async ({ id }: { id: string & IsUUID }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getAuthData();
      console.log(`Getting item by ID: ${id} for tenant: ${auth.tenantId}`);
      const item = await getItemUseCase.executeById(id, auth.tenantId);
      return ItemResponseMapper.toSingleResponse(item);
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
 * Get item by automation ID
 */
export const getItemByAutomationId = api<{ automationId: string & IsUUID }, SingleResponse<ItemResponseDto>>(
  { method: "GET", path: "/items/by-automation-id/:automationId", auth: true },
  async ({ automationId }: { automationId: string & IsUUID }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getAuthData();
      const item = await getItemUseCase.executeByAutomationId(automationId, auth.tenantId);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error getting item by automation ID:", err);
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  }
);

/**
 * Requeue a work item by automation ID
 */
export const requeueItem = api<{ automationId: string & IsUUID }, SingleResponse<ItemResponseDto>>(
  { method: "POST", path: "/items/requeue", auth: true },
  async ({ automationId }: { automationId: string & IsUUID }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      // Find the existing item by automation ID and create a copy
      const auth = getAuthData();
      const existingItem = await getItemUseCase.executeByAutomationId(automationId, auth.tenantId);
      const createInput = {
        tenantId: existingItem.tenantId,
        projectId: existingItem.projectId,
        automationId: existingItem.automationId,
        clientId: existingItem.clientId,
        priority: existingItem.priority,
        statusId: 1, // Reset to initial status
        data: existingItem.data,
        assignedBy: existingItem.assignedBy,
      };
      const newItem = await createItemUseCase.execute(createInput);
      return ItemResponseMapper.toSingleResponse(newItem);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error requeuing item:", err);
      throw new APIError(ErrCode.Internal, "Failed to requeue item");
    }
  }
);

/**
 * Get next item in queue
 */
export const getNextItem = api<GetNextItemRequestDto, SingleResponse<NextItemResponseDto>>(
  { method: "POST", path: "/items/next", auth: true },
  async (params: GetNextItemRequestDto): Promise<SingleResponse<NextItemResponseDto>> => {
    try {
      const auth = getAuthData();
      console.log(`Getting next item for project: ${params.projectId}, tenant: ${auth.tenantId}, user: ${auth.userID}`);
      
      const filters = ItemRequestMapper.toNextItemFilters(params, auth.tenantId);
      const { item, previousStatus } = await getNextItemUseCase.execute(filters, auth.userID);
      
      return ItemResponseMapper.toNextItemSingleResponse(item, previousStatus);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error getting next item:", err);
      throw new APIError(ErrCode.Internal, "Failed to get next item");
    }
  }
);

/**
 * Get items by project ID with optional filtering and pagination
 */
export const getItemsByProjectId = api<{projectId: string & IsUUID}, PaginatedListResponse<ItemResponseDto>>(
  { method: "GET", path: "/projects/:projectId/items", auth: true },
  async ({ projectId }: { projectId: string & IsUUID }): Promise<PaginatedListResponse<ItemResponseDto>> => {
    try {
      const auth = getAuthData();
      const filters = {
        tenantId: auth.tenantId,
      };
      
      const result = await listItemsUseCase.executeByProject(projectId, filters);
      return ItemResponseMapper.toPaginatedResponse(result);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error getting items by project ID:", err);
      throw new APIError(ErrCode.Internal, "Failed to get items");
    }
  }
);

/**
 * Update item
 */
export const updateItem = api<{ id: string & IsUUID } & UpdateItemRequestDto, SingleResponse<ItemResponseDto>>(
  { method: "PATCH", path: "/items/:id", auth: true },
  async (params: { id: string & IsUUID } & UpdateItemRequestDto): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const { id, ...updateData } = params;
      const auth = getAuthData();
      const updateInput = ItemRequestMapper.toUpdateInput(updateData);
      const item = await updateItemUseCase.execute(id, auth.tenantId, updateInput);
      return ItemResponseMapper.toSingleResponse(item);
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
export const deleteItem = api<{ id: string & IsUUID }, void>(
  { method: "DELETE", path: "/items/:id", auth: true },
  async ({ id }: { id: string & IsUUID }): Promise<void> => {
    try {
      const auth = getAuthData();
      await deleteItemUseCase.execute(id, auth.tenantId);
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
 * List all containers in Azure Cosmos DB (for testing connection)
 */
export const listCosmosContainers = api<{}, { containers: string[] }>(
  { method: "GET", path: "/cosmos/containers", auth: false },
  async (): Promise<{ containers: string[] }> => {
    try {
      const { client, databaseId } = getCosmosConfig();
      
      // Get the database
      const database = client.database(databaseId);
      
      // List all containers in the database
      const { resources: containers } = await database.containers.readAll().fetchAll();
      
      // Extract container ids
      const containerIds = containers.map(container => container.id);
      
      console.log(`Found ${containerIds.length} containers in database '${databaseId}':`, containerIds);
      
      return {
        containers: containerIds
      };
    } catch (err) {
      console.error("Error listing Cosmos DB containers:", err);
      throw new APIError(ErrCode.Internal, `Failed to list containers: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
);

// Legacy endpoints for backward compatibility
export const getItemByDisplayId = api<{ projectId: string & IsUUID, displayId: number }, SingleResponse<ItemResponseDto>>(
  { method: "GET", path: "/projects/:projectId/items/:displayId", auth: true },
  async ({ projectId, displayId }: { projectId: string & IsUUID, displayId: number }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const item = await getItemUseCase.executeByDisplayId(projectId, displayId);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Error getting item by display ID:", err);
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  }
);