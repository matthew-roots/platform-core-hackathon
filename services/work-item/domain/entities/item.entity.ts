/**
 * Item entity representing core domain object
 */

import { IsUUID } from "@/types/validations";
import { ItemStatus } from "@/db/client/enums";

/**
 * Embedded tag structure
 */
export interface EmbeddedTag {
  id: string;
  value: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Embedded user structure for items
 */
export interface EmbeddedUser {
  id: string & IsUUID;
  firstName: string | null;
  lastName: string | null;
  email: string;
}

/**
 * Embedded field structure for documents
 */
export interface EmbeddedField {
  id: string & IsUUID;
  documentId: string & IsUUID;
  itemId: string & IsUUID;
  organizationId: string & IsUUID;
  key: string;
  type: string;
  value: any; // JSON value
  confidence: number | null;
  boundingBox: any | null; // JSON value
  pageNumber: number | null;
  isValid: boolean;
  validationError: string | null;
  createdAt: Date;
  updatedAt: Date;
  extractedAt: Date | null;
  validatedAt: Date | null;
}

/**
 * Embedded document structure for items
 */
export interface EmbeddedDocument {
  id: string & IsUUID;
  itemId: string & IsUUID;
  organizationId: string & IsUUID;
  flowExecutionId: string & IsUUID;
  stepExecutionId: string | null;
  externalId: string | null;
  type: string;
  name: string;
  mimeType: string | null;
  size: number | null;
  storageUri: string | null;
  content: string | null;
  status: string;
  pageCount: number | null;
  language: string | null;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
  fields: EmbeddedField[];
}

/**
 * Embedded field extraction structure
 */
export interface EmbeddedFieldExtraction {
  id: string & IsUUID;
  itemReviewId: string & IsUUID;
  currentVersionId: string | null;
  temporalActivityId: string | null;
  status: string; // FieldStatus
  requiresReview: boolean;
  createdAt: Date;
  lastUpdated: Date;
}

/**
 * Embedded item review structure
 */
export interface EmbeddedItemReview {
  id: string & IsUUID;
  itemOrganizationId: string & IsUUID;
  itemId: string & IsUUID;
  fileId: string & IsUUID;
  flowExecutionId: string & IsUUID;
  temporalActivityId: string | null;
  itemNumber: string;
  status: string; // ReviewStatus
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
  fieldExtractions: EmbeddedFieldExtraction[];
}

export interface Item {
  id: string & IsUUID;
  organizationId: string & IsUUID;
  displayId?: number;
  projectId: string & IsUUID;
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
  lastUpdatedBy: string & IsUUID;
  status: ItemStatus;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
  tags: EmbeddedTag[];

  // New fields for enhanced functionality
  agentSummary: string | null;
  agentProcessingTime: number | null;
  assignedToUser: EmbeddedUser;
  documents: EmbeddedDocument[];
  itemReviews: EmbeddedItemReview[];
}

/**
 * Input for creating a new Item
 */
export interface CreateItemInput {
  organizationId: string & IsUUID;
  projectId: string & IsUUID;
  flowExecutionId: string & IsUUID;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  status: ItemStatus;
}

/**
 * Input for updating an existing Item
 */
export interface UpdateItemInput {
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  lastUpdatedBy?: string & IsUUID;
  status?: ItemStatus;
  deletedAt?: Date | null;
}

/**
 * Embedded file structure for items
 */
export interface ItemFile {
  id: string & IsUUID;
  workspaceId: string & IsUUID;
  filename: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  processedAt?: Date | null;
}
