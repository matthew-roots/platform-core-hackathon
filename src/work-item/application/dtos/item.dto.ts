/**
 * DTOs for Item operations
 */

// Request DTOs
export interface CreateItemRequestDto {
  tenantId: string;
  projectId: string;
  automationId?: string;
  clientId?: string;
  data?: Record<string, any>;
  assignedTo?: string;
  assignedBy?: string;
  priority?: number;
  statusId: number;
}

export interface UpdateItemRequestDto {
  data?: Record<string, any>;
  assignedTo?: string;
  assignedBy?: string;
  locked?: boolean;
  lockedBy?: string;
  priority?: number;
  lastUpdatedBy?: string;
  statusId?: number;
  attempts?: number;
}

export interface GetItemsRequestDto {
  tenantId?: string;
  projectId?: string;
  statusId?: number;
  assignedTo?: string;
  locked?: boolean;
  page?: number;
  limit?: number;
}

export interface AssignItemRequestDto {
  assignedTo: string;
  assignedBy: string;
}

// Response DTOs
export interface ItemResponseDto {
  id: string;
  tenantId: string;
  displayId?: number;
  projectId: string;
  automationId: string;
  clientId: string;
  data: Record<string, any>;
  assignedTo: string;
  assignedBy: string;
  locked: boolean;
  lockedBy: string;
  priority: number;
  lastUpdatedBy: string;
  statusId: number;
  attempts: number;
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