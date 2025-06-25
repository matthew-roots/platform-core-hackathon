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
import {
  CreateItemRequestDto,
  UpdateItemRequestDto,
  GetNextItemRequestDto,
  ItemResponseDto,
  NextItemResponseDto,
} from "../../application/dtos/item.dto";
import { ItemRequestMapper } from "../mappers/item-request.mapper";
import {
  SingleResponse,
  PaginatedListResponse,
} from "../../../_shared/responses";
import { IsUUID } from "../../../_shared/validations";
import { getCosmosConfig } from "../config/cosmos.config";
import log from "encore.dev/log";
import { paginatedResponse, singleResponse } from "@/_shared/utils";
import { SubjectType } from "../../../Identity/models";
import { faker } from "@faker-js/faker";

// Set up dependencies using the hexagonal architecture pattern
const { client, databaseId } = getCosmosConfig();
const itemRepository = new CosmosItemRepository(client, databaseId); // Use CosmosDB repository with configuration
const itemService = new ItemService(itemRepository);

/**
 * Get authenticated user data with validation
 * Currently mocked until auth services are fully up and running
 */
function getValidatedAuthData() {
  const auth = getAuthData();
  if (auth && auth.tenantId) {
    return auth;
  }

  // Return mock auth data for development/testing
  // TODO: Remove this mock when auth services are ready
  // Use the same faker seed (88) as the seeders for consistent data
  faker.seed(88); // Same seed as seeder config

  // Generate the first tenant ID (matches TenantSeeder pattern)
  const firstTenantId = faker.string.uuid();

  // Generate project IDs for that tenant (matches ProjectSeeder pattern)
  const projectIds = [faker.string.uuid(), faker.string.uuid()];

  // Reset faker state to avoid affecting other parts of the application
  faker.seed();

  return {
    userID: "12345678-1234-5678-9012-123456789012", // Mock user ID
    userType: SubjectType.User,
    tenantId: firstTenantId, // Uses same pattern as TenantSeeder
    projectIds: projectIds, // Uses same pattern as ProjectSeeder
    permissions: [
      "workItems:create",
      "workItems:read",
      "workItems:update",
      "workItems:delete",
      "workItems:list",
    ], // Mock permissions
  };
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
export const createItem = api<
  CreateItemRequestDto,
  SingleResponse<ItemResponseDto>
>(
  { method: "POST", path: "/items", expose: true },
  async (
    params: CreateItemRequestDto,
  ): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      const createInput = ItemRequestMapper.toCreateInput(
        params,
        auth.tenantId,
      );
      const item = await createItemUseCase.execute(createInput);
      return singleResponse<ItemResponseDto>({ data: item });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to create item", {
        error: err,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to create item");
    }
  },
);

/**
 * Get item by ID
 */
export const getItemById = api<
  { id: string & IsUUID },
  SingleResponse<ItemResponseDto>
>(
  { method: "GET", path: "/items/:id", expose: true },
  async ({
    id,
  }: {
    id: string & IsUUID;
  }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      log.debug("Getting item by ID", {
        itemId: id,
        tenantId: auth.tenantId,
      });
      const item = await getItemUseCase.executeById(id, auth.tenantId);
      return singleResponse<ItemResponseDto>({ data: item });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item by ID", {
        error: err,
        itemId: id,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  },
);

/**
 * Get item by automation ID
 */
export const getItemByAutomationId = api<
  { automationId: string & IsUUID },
  SingleResponse<ItemResponseDto>
>(
  { method: "GET", path: "/items/automation/:automationId", expose: true },
  async ({
    automationId,
  }: {
    automationId: string & IsUUID;
  }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      const item = await getItemUseCase.executeByAutomationId(
        automationId,
        auth.tenantId,
      );
      return singleResponse<ItemResponseDto>({ data: item });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item by automation ID", {
        error: err,
        automationId,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item");
    }
  },
);

/**
 * Requeue a work item by automation ID
 */
export const requeueItem = api<
  { automationId: string & IsUUID },
  SingleResponse<ItemResponseDto>
>(
  { method: "POST", path: "/items/requeue", expose: true },
  async ({
    automationId,
  }: {
    automationId: string & IsUUID;
  }): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();
      const item = await requeueItemUseCase.execute(
        automationId,
        auth.tenantId,
      );
      return singleResponse<ItemResponseDto>({ data: item });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to requeue item", {
        error: err,
        automationId,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to requeue item");
    }
  },
);

/**
 * Get next item in queue
 */
export const getNextItem = api<
  GetNextItemRequestDto,
  SingleResponse<NextItemResponseDto>
>(
  { method: "POST", path: "/items/next", expose: true },
  async (
    params: GetNextItemRequestDto,
  ): Promise<SingleResponse<NextItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();

      const filters = ItemRequestMapper.toNextItemFilters(
        params,
        auth.tenantId,
      );
      const { item, previousStatus } = await getNextItemUseCase.execute(
        filters,
        auth.userID,
      );

      return singleResponse<NextItemResponseDto>({
        data: { ...item, previousStatus },
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get next item", {
        error: err,
        projectId: params.projectId,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get next item");
    }
  },
);

/**
 * Get items by project ID with optional filtering and pagination
 */
export const getItemsByProjectId = api<
  { projectId: string & IsUUID },
  PaginatedListResponse<ItemResponseDto>
>(
  { method: "GET", path: "/projects/:projectId/items", expose: true },
  async ({
    projectId,
  }: {
    projectId: string & IsUUID;
  }): Promise<PaginatedListResponse<ItemResponseDto>> => {
    try {
      const auth = getValidatedAuthData();

      const filters = {
        tenantId: auth.tenantId,
      };

      const result = await listItemsUseCase.executeByProject(
        projectId,
        filters,
      );

      return paginatedResponse<ItemResponseDto>({
        data: result.items,
        total: result.total,
        page: result.page,
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get items by project ID", {
        error: err,
        projectId,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get items");
    }
  },
);

/**
 * Update item
 */
export const updateItem = api<
  { id: string & IsUUID } & UpdateItemRequestDto,
  SingleResponse<ItemResponseDto>
>(
  { method: "PATCH", path: "/items/:id", expose: true },
  async (
    params: { id: string & IsUUID } & UpdateItemRequestDto,
  ): Promise<SingleResponse<ItemResponseDto>> => {
    try {
      const { id, ...updateData } = params;
      const auth = getValidatedAuthData();
      const updateInput = ItemRequestMapper.toUpdateInput(updateData);
      const item = await updateItemUseCase.execute(
        id,
        auth.tenantId,
        updateInput,
      );
      return singleResponse<ItemResponseDto>({ data: item });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to update item", {
        error: err,
        itemId: params.id,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to update item");
    }
  },
);

/**
 * Delete item
 */
export const deleteItem = api<{ id: string & IsUUID }, void>(
  { method: "DELETE", path: "/items/:id", expose: true },
  async ({ id }: { id: string & IsUUID }): Promise<void> => {
    // Use log.info for immediate console output
    log.info("DELETE CONTROLLER CALLED", { itemId: id });
    try {
      const auth = getValidatedAuthData();
      log.info("DELETE CONTROLLER AUTH", {
        tenantId: auth.tenantId,
        userId: auth.userID,
        itemId: id,
      });
      await deleteItemUseCase.execute(id, auth.tenantId);
      log.info("DELETE CONTROLLER SUCCESS", { itemId: id });
    } catch (err) {
      log.error("DELETE CONTROLLER ERROR", err);
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to delete item", {
        error: err,
        itemId: id,
        tenantId: getAuthData()?.tenantId,
      });
      throw new APIError(ErrCode.Internal, "Failed to delete item");
    }
  },
);
