/**
 * DTOs for Tag operations
 */

import { IsUUID } from "@roots-ai/platform-types/validations";

// Request DTOs
export interface CreateTagRequestDto {
  name: string;
  itemId: string & IsUUID;
  projectId: string & IsUUID;
}

export interface AddTagToItemRequestDto {
  itemId: string & IsUUID;
  tagId: string & IsUUID;
  projectId: string & IsUUID;
}

export interface RemoveTagFromItemRequestDto {
  itemId: string & IsUUID;
  tagIds: (string & IsUUID)[];
  projectId: string & IsUUID;
}

export interface GetTagsForItemRequestDto {
  itemId: string & IsUUID;
  projectId: string & IsUUID;
}

export interface ListProjectTagsRequestDto {
  projectId: string & IsUUID;
  page?: number;
  limit?: number;
}

// Response DTOs
export interface TagResponseDto {
  id: string & IsUUID;
  value: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TagsListResponseDto {
  tags: TagResponseDto[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}
