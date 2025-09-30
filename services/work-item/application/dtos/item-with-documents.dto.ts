/**
 * Enhanced DTOs for Item operations with Documents and Fields
 */

import { ItemResponseDto, DocumentDto, FieldDto } from "./item.dto";

// Enhanced Item Response with Documents and/or Fields
export interface ItemWithDocumentsDto extends ItemResponseDto {
  /**
   * List of documents associated with this item
   */
  documents: DocumentDto[];
}

export interface ItemWithFieldsDto extends ItemResponseDto {
  fields: FieldDto[];
}

export interface ItemWithFieldsAndDocumentsDto extends ItemResponseDto {
  fields: FieldDto[];
  documents: DocumentDto[];
}

// Request DTOs for document operations
export interface GetItemWithDocumentsParams {
  id: string;
  projectId: string;
  includeFields?: boolean;
}

export interface GetItemDocumentsParams {
  id: string;
  projectId: string;
  type?: string;
  status?: string;
  includeFields?: boolean;
}

export interface GetItemFieldsParams {
  id: string;
  projectId: string;
  documentId?: string;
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