import { api, APIError, ErrCode } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
import {
  SingleResponse,
  PaginatedListResponse,
} from "../../../_shared/responses";
import { IsUUID } from "../../../_shared/validations";
import { AuthData } from "../../../Identity/models";
import { CosmosTagRepository } from "../adapters/repositories/cosmos-tag.repository";
import { getCosmosConfig } from "../config/cosmos.config";
import {
  CreateTagRequestDto,
  TagResponseDto,
  TagsListResponseDto,
  ListProjectTagsRequestDto,
} from "../../application/dtos/tag.dto";
import { ProjectTagSummary } from "../../domain/services/tag.service";

// Set up dependencies
const { client, databaseId } = getCosmosConfig();
const tagRepository = new CosmosTagRepository(client, databaseId);

/**
 * Get validated auth data, falling back to mock data until auth services are operational
 */
function getValidatedAuthData(): AuthData {
  try {
    const auth = getAuthData();
    if (auth && auth.tenantId) {
      return auth;
    }
  } catch (error) {
    // Auth data not available, fall back to mock
  }

  // Generate consistent mock data using the same seed as seeders
  faker.seed(88);

  const mockAuth: AuthData = {
    tenantId: faker.string.uuid(),
    userID: faker.string.uuid(),
    userType: "user" as any, // Mock user type - avoiding SubjectType import
    projectIds: [faker.string.uuid()],
    permissions: [
      "work-item:read",
      "work-item:write",
      "work-item:delete",
      "tag:read",
      "tag:write",
      "tag:delete",
    ],
  };

  // Reset faker seed to avoid affecting other parts of the application
  faker.seed();

  return mockAuth;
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
      const updatedTags = await tagRepository.addTagToItem(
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
      const allTags = await tagRepository.getProjectTags(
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

      const updatedTags = await tagRepository.addTagToItem(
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

      const updatedTags = await tagRepository.removeTagsFromItem(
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

      const tags = await tagRepository.getTagsForItem(itemId, auth.tenantId);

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

      const itemIds = await tagRepository.findItemsByTag(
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
