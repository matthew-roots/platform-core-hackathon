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
import { RequeueItemUseCase } from "../../application/use-cases/items/requeue-item.usecase";
import { CreateItemRequestDto, GetItemsRequestDto, UpdateItemRequestDto, GetNextItemRequestDto, ItemResponseDto, ItemsListResponseDto, NextItemResponseDto } from "../../application/dtos/item.dto";
import { ItemRequestMapper } from "../mappers/item-request.mapper";
import { ItemResponseMapper } from "../mappers/item-response.mapper";
import { SingleResponse, PaginatedListResponse  } from "../../../_shared/responses";
import { IsUUID } from "../../../_shared/validations";
import { getCosmosConfig } from "../config/cosmos.config";
import log from "encore.dev/log";

// Set up dependencies using the hexagonal architecture pattern
const { client, databaseId } = getCosmosConfig();
const itemRepository = new CosmosItemRepository(client, databaseId); // Use CosmosDB repository with configuration
const itemService = new ItemService(itemRepository);

/**
 * Get authenticated user data with validation
 */
function getValidatedAuthData() {
  const auth = getAuthData();
  if (!auth || !auth.tenantId) {
    throw new APIError(ErrCode.Unauthenticated, "Authentication required");
  }
  return auth;
}
const createItemUseCase = new CreateItemUseCase(itemService);
const getItemUseCase = new GetItemUseCase(itemService);
const updateItemUseCase = new UpdateItemUseCase(itemService);
const deleteItemUseCase = new DeleteItemUseCase(itemService);
const listItemsUseCase = new ListItemsUseCase(itemService);
const getNextItemUseCase = new GetNextItemUseCase(itemService);
const requeueItemUseCase = new RequeueItemUseCase(itemService);

/**
 * Create a new item
 */
export const createItem = api<CreateItemRequestDto, SingleResponse<ItemResponseDto>>(
  { method: "POST", path: "/items", auth: true },
  async (params: CreateItemRequestDto): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      const createInput = ItemRequestMapper.toCreateInput(params, auth.tenantId);
      const item = await createItemUseCase.execute(createInput);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to create item", err, { tenantId: getAuthData()?.tenantId });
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
      const auth = getValidatedAuthData();
      console.debug("Getting item by ID", { itemId: id, tenantId: auth.tenantId });
      const item = await getItemUseCase.executeById(id, auth.tenantId);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to get item by ID", err, { itemId: id, tenantId: getAuthData()?.tenantId });
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  }
);

/**
 * Get item by automation ID
 */
export const getItemByAutomationId = api<{ automationId: string & IsUUID }, SingleResponse<ItemResponseDto>>(
  { method: "GET", path: "/items/automation/:automationId", auth: true },
  async ({ automationId }: { automationId: string & IsUUID }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      const item = await getItemUseCase.executeByAutomationId(automationId, auth.tenantId);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to get item by automation ID", err, { automationId, tenantId: getAuthData()?.tenantId });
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
      const auth = getValidatedAuthData();
      const newItem = await requeueItemUseCase.execute(automationId, auth.tenantId);
      return ItemResponseMapper.toSingleResponse(newItem);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to requeue item", err, { automationId, tenantId: getAuthData()?.tenantId });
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
      const auth = getValidatedAuthData();
      console.debug("Getting next item in queue", { 
        projectId: params.projectId, 
        tenantId: auth.tenantId, 
        userId: auth.userID 
      });
      
      const filters = ItemRequestMapper.toNextItemFilters(params, auth.tenantId);
      const { item, previousStatus } = await getNextItemUseCase.execute(filters, auth.userID);
      
      return ItemResponseMapper.toNextItemSingleResponse(item, previousStatus);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to get next item", err, { 
        projectId: params.projectId, 
        tenantId: getAuthData()?.tenantId 
      });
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
      const auth = getValidatedAuthData();
      const filters = {
        tenantId: auth.tenantId,
      };
      
      const result = await listItemsUseCase.executeByProject(projectId, filters);
      return ItemResponseMapper.toPaginatedResponse(result);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to get items by project ID", err, { 
        projectId, 
        tenantId: getAuthData()?.tenantId 
      });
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
      const auth = getValidatedAuthData();
      const updateInput = ItemRequestMapper.toUpdateInput(updateData);
      const item = await updateItemUseCase.execute(id, auth.tenantId, updateInput);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to update item", err, { itemId: params.id, tenantId: getAuthData()?.tenantId });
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
    // Use log.info for immediate console output
    log.info("DELETE CONTROLLER CALLED", { itemId: id });
    try {
      const auth = getValidatedAuthData();
      log.info("DELETE CONTROLLER AUTH", { tenantId: auth.tenantId, userId: auth.userId, itemId: id });
      await deleteItemUseCase.execute(id, auth.tenantId);
      log.info("DELETE CONTROLLER SUCCESS", { itemId: id });
    } catch (err) {
      log.error("DELETE CONTROLLER ERROR", err);
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to delete item", err, { itemId: id, tenantId: getAuthData()?.tenantId });
      throw new APIError(ErrCode.Internal, "Failed to delete item");
    }
  }
);

// Legacy endpoints for backward compatibility
export const getItemByDisplayId = api<{ projectId: string & IsUUID, displayId: number }, SingleResponse<ItemResponseDto>>(
  { method: "GET", path: "/projects/:projectId/items/:displayId", auth: true },
  async ({ projectId, displayId }: { projectId: string & IsUUID, displayId: number }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      const item = await getItemUseCase.executeByDisplayId(projectId, displayId, auth.tenantId);
      return ItemResponseMapper.toSingleResponse(item);
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      console.error("Failed to get item by display ID", err, { 
        projectId, 
        displayId, 
        tenantId: getAuthData()?.tenantId 
      });
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  }
);