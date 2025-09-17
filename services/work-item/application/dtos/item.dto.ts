/**
 * DTOs for Item operations
 */

// Request DTOs
import { IsUUID } from "@/types/validations";
import { ItemStatus } from "@/db/client/enums";

export interface CreateItemRequestDto {
  projectId: string & IsUUID;
  orgId: string & IsUUID;
  flowExecutionId: string & IsUUID;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  status: ItemStatus;
}

export interface UpdateItemRequestDto {
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  lastUpdatedBy?: string & IsUUID;
  status?: ItemStatus;
  deletedAt?: Date;
}

export interface GetItemsRequestDto {
  tenantId: string & IsUUID;
  projectId: string & IsUUID;
  status?: ItemStatus;
  assignedTo?: string & IsUUID;
  page?: number;
  limit?: number;
}

export interface AssignItemRequestDto {
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
}

// Response DTOs
export interface ItemResponseDto {
  id: string & IsUUID;
  tenantId: string & IsUUID;
  orgId: string & IsUUID;
  displayId?: number;
  projectId: string & IsUUID;
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
  lastUpdatedBy: string & IsUUID;
  status: ItemStatus;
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
  previousStatus?: ItemStatus; // Previous status before locking
}
