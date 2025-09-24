import log from "encore.dev/log";
import { api, APIError, ErrCode } from "encore.dev/api";
import {
  CreateItemRequestDto,
  UpdateItemRequestDto,
  ItemResponseDto,
} from "@/work-item/application/dtos/item.dto";
import {
  GridSearchRequestDto,
  GridSearchResponseDto,
} from "@/work-item/application/dtos/grid-search.dto";
import { ItemRequestMapper } from "@/work-item/infrastructure/mappers/item-request.mapper";
import { ItemResponseMapper } from "@/work-item/infrastructure/mappers/item-response.mapper";
import {
  SingleResponse,
  PaginatedListResponse,
} from "@roots-ai/platform-types/responses";
import { IsUUID } from "@/types/validations";
import { getDependencyContainer } from "@/work-item/infrastructure/config/dependencies";
import {
  paginatedResponse,
  singleResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkOrganizationAccess,
  checkProjectAccess,
} from "@/auth/utils/check-access";

// Get dependencies from the container
const container = getDependencyContainer();

// Extract use cases from container
const {
  createItemUseCase,
  getItemUseCase,
  updateItemUseCase,
  deleteItemUseCase,
  listItemsUseCase,
  gridSearchItemsUseCase,
} = container;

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
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(params.projectId);
      const createInput = ItemRequestMapper.toCreateInput(
        params,
        auth.organizationId,
      );
      const item = await createItemUseCase.execute(createInput);
      return singleResponse<ItemResponseDto>({
        data: ItemResponseMapper.toResponseDto(item),
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to create item", {
        error: err,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to create item");
    }
  },
);

/**
 * Get item by ID
 */
export const getItemById = api<
  { id: string & IsUUID; projectId: string & IsUUID },
  SingleResponse<ItemResponseDto>
>(
  { method: "GET", path: "/items/:id", expose: true },
  async ({
    id,
    projectId,
  }: {
    id: string & IsUUID;
    projectId: string & IsUUID;
  }): Promise<SingleResponse<ItemResponseDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      log.debug("Getting item by ID", {
        itemId: id,
        organizationId: auth.organizationId,
      });
      const item = await getItemUseCase.executeById(id, auth.organizationId);
      return singleResponse<ItemResponseDto>({
        data: ItemResponseMapper.toResponseDto(item),
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item by ID", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item");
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
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);

      const filters = {
        organizationId: auth.organizationId,
      };

      const result = await listItemsUseCase.executeByProject(
        projectId,
        filters,
      );

      return paginatedResponse<ItemResponseDto>({
        data: ItemResponseMapper.toResponseDtoArray(result.items),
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
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get items");
    }
  },
);

/**
 * Update item
 */
export const updateItem = api<
  { id: string & IsUUID; projectId: string & IsUUID } & UpdateItemRequestDto,
  SingleResponse<ItemResponseDto>
>(
  { method: "PATCH", path: "/items/:id", expose: true },
  async (
    params: {
      id: string & IsUUID;
      projectId: string & IsUUID;
    } & UpdateItemRequestDto,
  ): Promise<SingleResponse<ItemResponseDto>> => {
    let auth;
    try {
      const { id, projectId, ...updateData } = params;
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      const updateInput = ItemRequestMapper.toUpdateInput(updateData);
      const item = await updateItemUseCase.execute(
        id,
        auth.organizationId,
        updateInput,
      );
      return singleResponse<ItemResponseDto>({
        data: ItemResponseMapper.toResponseDto(item),
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to update item", {
        error: err,
        itemId: params.id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to update item");
    }
  },
);

/**
 * Delete item
 */
export const deleteItem = api<
  { id: string & IsUUID; projectId: string & IsUUID },
  void
>(
  { method: "DELETE", path: "/items/:id", expose: true },
  async ({
    id,
    projectId,
  }: {
    id: string & IsUUID;
    projectId: string & IsUUID;
  }): Promise<void> => {
    // Use log.info for immediate console output
    log.info("DELETE CONTROLLER CALLED", { itemId: id });
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      log.info("DELETE CONTROLLER AUTH", {
        organizationId: auth.organizationId,
        userId: auth.userID,
        itemId: id,
      });
      await deleteItemUseCase.execute(id, auth.organizationId);
      log.info("DELETE CONTROLLER SUCCESS", { itemId: id });
    } catch (err) {
      log.error("DELETE CONTROLLER ERROR", err);
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to delete item", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to delete item");
    }
  },
);

/**
 * Grid search items for AG Grid
 */
export const gridSearchItems = api<
  GridSearchRequestDto,
  GridSearchResponseDto
>(
  { method: "POST", path: "/projects/:projectId/items/grid-search", expose: true },
  async (params: GridSearchRequestDto): Promise<GridSearchResponseDto> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(params.projectId);

      log.debug("Grid searching items", {
        projectId: params.projectId,
        organizationId: auth.organizationId,
        startRow: params.startRow,
        endRow: params.endRow,
        hasFilters: !!params.filterModel,
        hasSort: !!params.sortModel,
      });

      const result = await gridSearchItemsUseCase.execute(params, auth.organizationId);

      return result;
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to grid search items", {
        error: err,
        projectId: params.projectId,
        organizationId: auth?.organizationId,
        startRow: params.startRow,
        endRow: params.endRow,
      });
      throw new APIError(ErrCode.Internal, "Failed to search items");
    }
  },
);
