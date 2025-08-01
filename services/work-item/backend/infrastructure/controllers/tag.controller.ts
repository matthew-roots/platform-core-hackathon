import { api, APIError, ErrCode } from "encore.dev/api";
import log from "encore.dev/log";
import {
  SingleResponse,
  PaginatedListResponse,
} from "@roots-ai/platform-types/responses";
import { IsUUID } from "@roots-ai/platform-types/validations";
import {
  CreateTagRequestDto,
  TagResponseDto,
  ListProjectTagsRequestDto,
} from "@/work-item/backend/application/dtos/tag.dto";
import { ProjectTagSummary } from "@/work-item/backend/domain/services/tag.service";
import { getDependencyContainer } from "@/work-item/backend/infrastructure/config/dependencies";

// Get dependencies from the container
const container = getDependencyContainer();

// Extract use cases from container
const {
  addTagToItemUseCase,
  removeTagsFromItemUseCase,
  getTagsForItemUseCase,
  listProjectTagsUseCase,
  findItemsByTagUseCase,
} = container;

/**
 * Get validated auth data, falling back to mock data until auth services are operational
 */
function getValidatedAuthData() {
  // Return mock auth data for development/testing
  // TODO: Remove this mock when auth services are ready
  // Using consistent IDs for testing purposes
  return {
    userID: "12345678-1234-5678-9012-123456789012", // Mock user ID
    userType: "user" as any, // Mock user type - avoiding SubjectType import
    tenantId: "01234567-89ab-7def-8123-456789abcdef", // Fixed tenant ID for testing
    projectIds: [
      "01234567-89ab-7def-8123-456789abcde0", // Fixed project ID 1
      "01234567-89ab-7def-8123-456789abcde1", // Fixed project ID 2
    ],
    permissions: [
      "work-item:read",
      "work-item:write",
      "work-item:delete",
      "tag:read",
      "tag:write",
      "tag:delete",
    ],
  };
}

/**
 * Create a new tag for an item
 */
export const createTag = api<
  CreateTagRequestDto,
  SingleResponse<TagResponseDto>
>(
  { method: "POST", path: "/tags", expose: true },
  async (
    params: CreateTagRequestDto,
  ): Promise<SingleResponse<TagResponseDto>> => {
    try {
      const auth = getValidatedAuthData();

      // Add tag to the specified item
      const updatedTags = await addTagToItemUseCase.execute(
        params.itemId,
        auth.tenantId,
        params.name,
      );

      // Find the newly created tag
      const newTag = updatedTags.find(
        (tag) => tag.value.toLowerCase() === params.name.toLowerCase(),
      );

      if (!newTag) {
        throw new APIError(ErrCode.Internal, "Failed to create tag");
      }

      return {
        data: {
          id: newTag.id as string & IsUUID,
          value: newTag.value,
          createdAt: new Date(newTag.createdAt),
          updatedAt: new Date(newTag.updatedAt),
        },
      };
    } catch (error) {
      log.error("Error creating tag:", { error });
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to create tag");
    }
  },
);

/**
 * List all tags used in a project with usage statistics
 */
export const listTags = api<
  ListProjectTagsRequestDto,
  PaginatedListResponse<ProjectTagSummary>
>(
  { method: "GET", path: "/projects/:projectId/tags", expose: true },
  async (
    params: ListProjectTagsRequestDto,
  ): Promise<PaginatedListResponse<ProjectTagSummary>> => {
    try {
      const auth = getValidatedAuthData();
      const page = params.page || 1;
      const limit = params.limit || 20;

      // Get all project tags
      const allTags = await listProjectTagsUseCase.execute(
        params.projectId,
        auth.tenantId,
      );

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedTags = allTags.slice(startIndex, endIndex);

      return {
        data: paginatedTags,
        meta: {
          total: allTags.length,
          perPage: limit,
          page: page,
        },
        links: {
          next:
            endIndex < allTags.length
              ? `/projects/${params.projectId}/tags?page=${
                  page + 1
                }&limit=${limit}`
              : undefined,
          prev:
            page > 1
              ? `/projects/${params.projectId}/tags?page=${
                  page - 1
                }&limit=${limit}`
              : undefined,
        },
      };
    } catch (error) {
      log.error("Error listing tags:", { error });
      throw new APIError(ErrCode.Internal, "Failed to list tags");
    }
  },
);

/**
 * Add a tag to an item
 */
export const addTagToItem = api<
  { itemId: string & IsUUID; tagName: string },
  SingleResponse<TagResponseDto[]>
>(
  { method: "POST", path: "/items/:itemId/tags", expose: true },
  async ({ itemId, tagName }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getValidatedAuthData();

      const updatedTags = await addTagToItemUseCase.execute(
        itemId,
        auth.tenantId,
        tagName,
      );

      return {
        data: updatedTags.map((tag) => ({
          id: tag.id as string & IsUUID,
          value: tag.value,
          createdAt: new Date(tag.createdAt),
          updatedAt: new Date(tag.updatedAt),
        })),
      };
    } catch (error) {
      log.error("Error adding tag to item:", { error });
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to add tag to item");
    }
  },
);

/**
 * Remove tags from an item
 */
export const removeTagFromItem = api<
  { itemId: string & IsUUID; tagIds: string[] },
  SingleResponse<TagResponseDto[]>
>(
  { method: "DELETE", path: "/items/:itemId/tags", expose: true },
  async ({ itemId, tagIds }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getValidatedAuthData();

      const updatedTags = await removeTagsFromItemUseCase.execute(
        itemId,
        auth.tenantId,
        tagIds,
      );

      return {
        data: updatedTags.map((tag) => ({
          id: tag.id as string & IsUUID,
          value: tag.value,
          createdAt: new Date(tag.createdAt),
          updatedAt: new Date(tag.updatedAt),
        })),
      };
    } catch (error) {
      log.error("Error removing tags from item:", { error });
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to remove tags from item");
    }
  },
);

/**
 * Get all tags for a specific item
 */
export const getTagsForItem = api<
  { itemId: string & IsUUID },
  SingleResponse<TagResponseDto[]>
>(
  { method: "GET", path: "/items/:itemId/tags", expose: true },
  async ({ itemId }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getValidatedAuthData();

      const tags = await getTagsForItemUseCase.execute(itemId, auth.tenantId);

      return {
        data: tags.map((tag) => ({
          id: tag.id as string & IsUUID,
          value: tag.value,
          createdAt: new Date(tag.createdAt),
          updatedAt: new Date(tag.updatedAt),
        })),
      };
    } catch (error) {
      log.error("Error getting tags for item:", { error });
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to get tags for item");
    }
  },
);

/**
 * Find items by tag value
 */
export const getItemsByTag = api<
  { projectId: string & IsUUID; tagValue: string },
  SingleResponse<string[]>
>(
  {
    method: "GET",
    path: "/projects/:projectId/tags/:tagValue/items",
    expose: true,
  },
  async ({ projectId, tagValue }): Promise<SingleResponse<string[]>> => {
    try {
      const auth = getValidatedAuthData();

      const itemIds = await findItemsByTagUseCase.execute(
        tagValue,
        projectId,
        auth.tenantId,
      );

      return {
        data: itemIds,
      };
    } catch (error) {
      log.error("Error finding items by tag:", { error });
      throw new APIError(ErrCode.Internal, "Failed to find items by tag");
    }
  },
);
