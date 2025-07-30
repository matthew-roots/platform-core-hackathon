/**
 * DTOs for Item operations
 */

// Request DTOs
import { IsUUID } from "@roots-ai/platform-types/validations";

export interface CreateItemRequestDto {
  projectId: string & IsUUID;
  automationId?: string & IsUUID;
  clientId?: string;
  data?: Record<string, any>;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  priority?: number;
  statusId: number;
  nextReviewDate?: Date;
  deletedAt?: Date;
}

export interface UpdateItemRequestDto {
  data?: Record<string, any>;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  locked?: boolean;
  lockedBy?: string & IsUUID;
  priority?: number;
  lastUpdatedBy?: string & IsUUID;
  statusId?: number;
  attempts?: number;
  nextReviewDate?: Date;
  deletedAt?: Date;
}

export interface GetItemsRequestDto {
  tenantId: string & IsUUID;
  projectId: string & IsUUID;
  statusId?: number;
  assignedTo?: string & IsUUID;
  locked?: boolean;
  page?: number;
  limit?: number;
}

export interface AssignItemRequestDto {
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
}

export interface GetNextItemRequestDto {
  projectId: string & IsUUID;
  itemId?: string & IsUUID; // Optional item trace ID for specific item retrieval
  clientId?: string; // Optional client ID filter
  tagsInclude?: string[]; // Tags that must be present on the item
  tagsExclude?: string[]; // Tags that must not be present on the item
}

// Response DTOs
export interface ItemResponseDto {
  id: string & IsUUID;
  tenantId: string & IsUUID;
  displayId?: number;
  projectId: string & IsUUID;
  automationId: string & IsUUID;
  clientId: string;
  data: Record<string, any>;
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
  locked: boolean;
  lockedBy: string & IsUUID;
  priority: number;
  lastUpdatedBy: string & IsUUID;
  statusId: number;
  attempts: number;
  nextReviewDate?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ItemsListResponseDto {
  items: ItemResponseDto[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface NextItemResponseDto extends ItemResponseDto {
  previousStatus?: number; // Previous status ID before locking
}
