import { api, APIError, ErrCode } from "encore.dev/api";
import log from "encore.dev/log";
import {
  SingleResponse,
  PaginatedListResponse,
} from "@roots-ai/platform-types/responses";
import { IsUUID } from "@/types/validations";
import {
  CreateTagRequestDto,
  TagResponseDto,
  ListProjectTagsRequestDto,
} from "@/work-item/application/dtos/tag.dto";
import { ProjectTagSummary } from "@/work-item/domain/services/tag.service";
import { getDependencyContainer } from "@/work-item/infrastructure/config/dependencies";
import {
  getAuthDataOrThrow,
  checkOrganizationAccess,
  checkProjectAccess,
} from "@/auth/utils/check-access";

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
      const auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(params.projectId);
      // Add tag to the specified item
      const updatedTags = await addTagToItemUseCase.execute(
        params.itemId,
        auth.organizationId,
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
      const auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(params.projectId);
      const page = params.page || 1;
      const limit = params.limit || 20;

      // Get all project tags
      const allTags = await listProjectTagsUseCase.execute(
        params.projectId,
        auth.organizationId,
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
  { itemId: string & IsUUID; tagName: string; projectId: string & IsUUID },
  SingleResponse<TagResponseDto[]>
>(
  { method: "POST", path: "/items/:itemId/tags", expose: true },
  async ({
    itemId,
    tagName,
    projectId,
  }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);

      const updatedTags = await addTagToItemUseCase.execute(
        itemId,
        auth.organizationId,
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
  { itemId: string & IsUUID; tagIds: string[]; projectId: string & IsUUID },
  SingleResponse<TagResponseDto[]>
>(
  { method: "DELETE", path: "/items/:itemId/tags", expose: true },
  async ({
    itemId,
    tagIds,
    projectId,
  }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);

      const updatedTags = await removeTagsFromItemUseCase.execute(
        itemId,
        auth.organizationId,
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
  { itemId: string & IsUUID; projectId: string & IsUUID },
  SingleResponse<TagResponseDto[]>
>(
  { method: "GET", path: "/items/:itemId/tags", expose: true },
  async ({ itemId, projectId }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);

      const tags = await getTagsForItemUseCase.execute(
        itemId,
        auth.organizationId,
      );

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
      const auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);

      const itemIds = await findItemsByTagUseCase.execute(
        tagValue,
        projectId,
        auth.organizationId,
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
