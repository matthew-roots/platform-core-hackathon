/**
 * Enhanced DTOs for Item operations with Documents and Fields
 */

import { IsUUID } from "@/types/validations";
import { ItemResponseDto } from "./item.dto";

// Document and Field DTOs
export interface FieldDto {
  id: string;
  documentId: string;
  itemId: string;
  key: string;
  type: string;
  value: any;
  confidence?: number;
  boundingBox?: any;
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
  fields?: FieldDto[];
}

// Enhanced Item Response with Documents and/or Fields
export interface ItemWithDocumentsDto extends ItemResponseDto {
  documents?: DocumentDto[];
}

export interface ItemWithFieldsDto extends ItemResponseDto {
  fields?: FieldDto[];
}

export interface ItemWithFieldsAndDocumentsDto extends ItemResponseDto {
  fields?: FieldDto[];
  documents?: DocumentDto[];
}

// Request DTOs for document operations
export interface GetItemWithDocumentsParams {
  id: string & IsUUID;
  projectId: string & IsUUID;
  includeFields?: boolean;
}

export interface GetItemDocumentsParams {
  id: string & IsUUID;
  projectId: string & IsUUID;
  type?: string;
  status?: string;
  includeFields?: boolean;
}

export interface GetItemFieldsParams {
  id: string & IsUUID;
  projectId: string & IsUUID;
  documentId?: string & IsUUID;
  key?: string;
  type?: string;
}

// Response DTOs
export interface DocumentsListResponseDto {
  documents: DocumentDto[];
  total: number;
}

export interface FieldsListResponseDto {
  fields: FieldDto[];
  total: number;
}