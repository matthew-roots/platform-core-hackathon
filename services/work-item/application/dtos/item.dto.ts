/**
 * DTOs for Item operations
 */

// Request DTOs
import { ItemStatus, ReviewStatus, FieldStatus } from "@/db/client/enums";

export interface CreateItemRequestDto {
  projectId: string;
  organizationId: string;
  assignedTo?: string;
  assignedBy?: string;
  status: ItemStatus;
}

export interface UpdateItemRequestDto {
  assignedTo?: string;
  assignedBy?: string;
  lastUpdatedBy?: string;
  status?: ItemStatus;
  deletedAt?: Date;
}

export interface GetItemsRequestDto {
  organizationId: string;
  projectId: string;
  status?: ItemStatus;
  assignedTo?: string;
  page?: number;
  limit?: number;
}

export interface AssignItemRequestDto {
  assignedTo: string;
  assignedBy: string;
}

// Supporting DTOs for nested data
export interface UserDto {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
}

export interface FieldDto {
  id: string;
  documentId: string;
  itemId: string;
  organizationId: string;
  key: string;
  type: string;
  value: any; // JSON value
  confidence?: number;
  boundingBox?: any; // JSON value
  pageNumber?: number;
  isValid: boolean;
  validationError?: string;
  createdAt: Date;
  updatedAt: Date;
  extractedAt?: Date;
  validatedAt?: Date;
}

export interface DocumentDto {
  id: string;
  itemId: string;
  organizationId: string;
  flowExecutionId: string;
  stepExecutionId?: string;
  externalId?: string;
  type: string;
  name: string;
  mimeType?: string;
  size?: number;
  storageUri?: string;
  content?: string;
  status: string;
  pageCount?: number;
  language?: string;
  createdAt: Date;
  updatedAt: Date;
  processedAt?: Date;
  fields: FieldDto[];
}

export interface FieldExtractionDto {
  id: string;
  itemReviewId: string;
  currentVersionId: string | null;
  temporalActivityId: string | null;
  status: FieldStatus;
  requiresReview: boolean;
  createdAt: Date;
  lastUpdated: Date;
}

export interface ItemReviewDto {
  id: string;
  itemOrganizationId: string;
  itemId: string;
  fileId: string;
  flowExecutionId: string;
  temporalActivityId: string | null;
  itemNumber: string;
  status: ReviewStatus;
  agentName: string;
  agentVersion: string;
  totalFields: number;
  completedFields: number;
  requiredFields: number;
  fieldsNeedReview: number;
  completionPercentage: number;
  assignedTo: string | null;
  createdAt: Date;
  submittedAt: Date | null;
  completedAt: Date | null;
  fieldExtractions: FieldExtractionDto[];
}

// Response DTOs
export interface ItemResponseDto {
  // Existing fields (preserved for compatibility)
  id: string;
  organizationId: string;
  displayId: number;
  projectId: string;
  assignedTo: string;
  assignedBy: string;
  lastUpdatedBy: string;
  status: ItemStatus;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;

  // New fields requested by frontend
  agentSummary: string | null;
  agentProcessingTime: number | null;
  assignedToUser: UserDto;
  documents: DocumentDto[];
  itemReviews: ItemReviewDto[];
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
