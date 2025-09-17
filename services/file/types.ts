/**
 * Type definitions for the upload service
 * 
 * Centralizes all TypeScript interfaces and types used across
 * the upload service for better type safety and maintainability.
 */

import type { UploadValidationFields } from "./validation";

/**
 * Response structure for upload operations
 */
export interface UploadResponse {
  success: boolean;
  message: string;
  files: UploadFileResult[];
}

/**
 * Individual file result in upload response
 */
export interface UploadFileResult {
  id?: string;
  filename: string;
  storageId?: string;
  fileSize?: number;
  mimeType?: string;
  error?: string;
  success: boolean;
}

/**
 * Internal result structure for streaming uploads
 */
export interface StreamingUploadResult {
  fileId: string;
  filename: string;
  storageId: string;
  fileSize: number;
  mimeType: string;
  success: boolean;
  error?: string;
}

/**
 * Form fields extracted from multipart upload
 */
export interface UploadFormFields extends UploadValidationFields {
  // Inherits: organizationId, workspaceId, category, createdBy
}

/**
 * Response structure for file retrieval operations
 */
export interface FileResponse {
  success: boolean;
  message: string;
  file: FileResult;
}

/**
 * File metadata result for retrieval operations
 */
export interface FileResult {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  category: string;
  storageId: string;
  downloadUrl: string;
  createdAt: string;
  createdBy: string;
  metadata?: any;
}

/**
 * File processing context for internal operations
 */
export interface FileProcessingContext {
  fileId: string;
  filename: string;
  safeFilename: string;
  mimeType: string;
  validatedMimeType: string;
  fileExtension: string;
  fileSize: number;
  chunks: Buffer[];
  streamEnded: boolean;
}

/**
 * Azure blob configuration for a specific file
 */
export interface BlobConfig {
  containerName: string;
  blobPath: string;
  fullUrl: string;
}

/**
 * Upload operation metadata
 */
export interface UploadMetadata {
  originalFilename: string;
  uploadedBy: string;
  category: string;
  orgId: string;
  workspaceId: string;
  uploadId: string;
}

/**
 * Error context for structured logging
 */
export interface ErrorContext {
  fileId?: string;
  filename?: string;
  operation: string;
  error: string;
  [key: string]: any;
}
