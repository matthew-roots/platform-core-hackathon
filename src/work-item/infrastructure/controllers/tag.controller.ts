import { api, APIError, ErrCode } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { SingleResponse, PaginatedListResponse } from "../../../_shared/responses";
import { IsUUID } from "../../../_shared/validations";
import { CosmosTagRepository } from "../adapters/repositories/cosmos-tag.repository";
import { getCosmosConfig } from "../config/cosmos.config";
import { 
  CreateTagRequestDto,
  TagResponseDto,
  TagsListResponseDto,
  ListProjectTagsRequestDto
} from "../../application/dtos/tag.dto";
import { EmbeddedTag, ProjectTagSummary } from "../../domain/services/tag.service";

// Set up dependencies
const { client, databaseId } = getCosmosConfig();
const tagRepository = new CosmosTagRepository(client, databaseId);

/**
 * Create a new tag for an item
 */
export const createTag = api<CreateTagRequestDto, SingleResponse<TagResponseDto>>(
  { method: "POST", path: "/tags", auth: true },
  async (params: CreateTagRequestDto): Promise<SingleResponse<TagResponseDto>> => {
    try {
      const auth = getAuthData();
      
      // Add tag to the specified item
      const updatedTags = await tagRepository.addTagToItem(params.itemId, auth.tenantId, params.name);
      
      // Find the newly created tag
      const newTag = updatedTags.find(tag => tag.value.toLowerCase() === params.name.toLowerCase());
      
      if (!newTag) {
        throw new APIError(ErrCode.Internal, "Failed to create tag");
      }

      return {
        data: {
          id: newTag.id as string & IsUUID,
          value: newTag.value,
          createdAt: new Date(newTag.createdAt),
          updatedAt: new Date(newTag.updatedAt)
        }
      };
    } catch (error) {
      console.error("Error creating tag:", error);
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to create tag");
    }
  }
);

/**
 * List all tags used in a project with usage statistics
 */
export const listTags = api<ListProjectTagsRequestDto, PaginatedListResponse<ProjectTagSummary>>(
  { method: "GET", path: "/projects/:projectId/tags", auth: true },
  async (params: ListProjectTagsRequestDto): Promise<PaginatedListResponse<ProjectTagSummary>> => {
    try {
      const auth = getAuthData();
      const page = params.page || 1;
      const limit = params.limit || 20;
      
      // Get all project tags
      const allTags = await tagRepository.getProjectTags(params.projectId, auth.tenantId);
      
      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedTags = allTags.slice(startIndex, endIndex);
      
      return {
        data: paginatedTags,
        meta: {
          total: allTags.length,
          perPage: limit,
          page: page
        },
        links: {
          next: endIndex < allTags.length ? `/projects/${params.projectId}/tags?page=${page + 1}&limit=${limit}` : undefined,
          prev: page > 1 ? `/projects/${params.projectId}/tags?page=${page - 1}&limit=${limit}` : undefined
        }
      };
    } catch (error) {
      console.error("Error listing tags:", error);
      throw new APIError(ErrCode.Internal, "Failed to list tags");
    }
  }
);

/**
 * Add a tag to an item
 */
export const addTagToItem = api<{ itemId: string & IsUUID; tagName: string }, SingleResponse<TagResponseDto[]>>(
  { method: "POST", path: "/items/:itemId/tags", auth: true },
  async ({ itemId, tagName }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getAuthData();
      
      const updatedTags = await tagRepository.addTagToItem(itemId, auth.tenantId, tagName);
      
      return {
        data: updatedTags.map(tag => ({
          id: tag.id as string & IsUUID,
          value: tag.value,
          createdAt: new Date(tag.createdAt),
          updatedAt: new Date(tag.updatedAt)
        }))
      };
    } catch (error) {
      console.error("Error adding tag to item:", error);
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to add tag to item");
    }
  }
);

/**
 * Remove tags from an item
 */
export const removeTagFromItem = api<{ itemId: string & IsUUID; tagIds: string[] }, SingleResponse<TagResponseDto[]>>(
  { method: "DELETE", path: "/items/:itemId/tags", auth: true },
  async ({ itemId, tagIds }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getAuthData();
      
      const updatedTags = await tagRepository.removeTagsFromItem(itemId, auth.tenantId, tagIds);
      
      return {
        data: updatedTags.map(tag => ({
          id: tag.id as string & IsUUID,
          value: tag.value,
          createdAt: new Date(tag.createdAt),
          updatedAt: new Date(tag.updatedAt)
        }))
      };
    } catch (error) {
      console.error("Error removing tags from item:", error);
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to remove tags from item");
    }
  }
);

/**
 * Get all tags for a specific item
 */
export const getTagsForItem = api<{ itemId: string & IsUUID }, SingleResponse<TagResponseDto[]>>(
  { method: "GET", path: "/items/:itemId/tags", auth: true },
  async ({ itemId }): Promise<SingleResponse<TagResponseDto[]>> => {
    try {
      const auth = getAuthData();
      
      const tags = await tagRepository.getTagsForItem(itemId, auth.tenantId);
      
      return {
        data: tags.map(tag => ({
          id: tag.id as string & IsUUID,
          value: tag.value,
          createdAt: new Date(tag.createdAt),
          updatedAt: new Date(tag.updatedAt)
        }))
      };
    } catch (error) {
      console.error("Error getting tags for item:", error);
      if (error instanceof Error) {
        throw new APIError(ErrCode.InvalidArgument, error.message);
      }
      throw new APIError(ErrCode.Internal, "Failed to get tags for item");
    }
  }
);

/**
 * Find items by tag value
 */
export const getItemsByTag = api<{ projectId: string & IsUUID; tagValue: string }, SingleResponse<string[]>>(
  { method: "GET", path: "/projects/:projectId/tags/:tagValue/items", auth: true },
  async ({ projectId, tagValue }): Promise<SingleResponse<string[]>> => {
    try {
      const auth = getAuthData();
      
      const itemIds = await tagRepository.findItemsByTag(tagValue, projectId, auth.tenantId);
      
      return {
        data: itemIds
      };
    } catch (error) {
      console.error("Error finding items by tag:", error);
      throw new APIError(ErrCode.Internal, "Failed to find items by tag");
    }
  }
);
