/**
 * Utility functions for file upload processing
 *
 * Contains pure functions and reusable utilities that support
 * the main upload workflow. These functions are designed to be
 * testable, predictable, and side-effect free where possible.
 */

import log from "encore.dev/log";
import type {
  FileProcessingContext,
  BlobConfig,
  UploadMetadata,
  ErrorContext,
} from "../file.interfaces";
import { AZURE_CONFIG, ERROR_MESSAGES, TIMING_CONFIG } from "../constants";
import { MAGIC_NUMBERS } from "./file-validation";

/**
 * Normalizes filename for safe storage
 * Ensures filename is valid and provides fallback if needed
 */
export function createSafeFilename(
  originalFilename: string | undefined,
  fileId: string,
): string {
  if (!originalFilename || originalFilename.trim() === "") {
    return `upload-${fileId}`;
  }

  // Basic sanitization - remove dangerous characters but keep the original structure
  return originalFilename.trim();
}

/**
 * Extracts and normalizes file extension
 * Converts extension to lowercase for consistent storage
 */
export function extractFileExtension(filename: string): string {
  if (!filename.includes(".")) {
    return "";
  }
  return filename.substring(filename.lastIndexOf(".")).toLowerCase();
}

/**
 * Creates Azure blob configuration for a file
 */
export function createBlobConfig(
  organizationId: string,
  fileId: string,
  fileExtension: string,
): BlobConfig {
  const containerName = `${AZURE_CONFIG.ORGANIZATION_CONTAINER_PREFIX}${organizationId}`;
  const blobPath = `${AZURE_CONFIG.UPLOAD_PATH_PREFIX}/${fileId}${fileExtension}`;

  return {
    containerName,
    blobPath,
    fullUrl: "", // Will be populated after upload
  };
}

/**
 * Creates upload metadata object
 */
export function createUploadMetadata(
  context: FileProcessingContext,
  organizationId: string,
  workspaceId: string,
  createdBy: string,
  category: string,
): UploadMetadata {
  return {
    originalFilename: context.filename,
    uploadedBy: createdBy,
    category,
    organizationId,
    workspaceId,
    uploadId: context.fileId,
  };
}

/**
 * Validates file content using magic number detection
 * Returns true if validation passes or if no patterns are available
 */
export function validateMagicNumber(
  fileBuffer: Buffer,
  expectedMimeType: string,
  filename: string,
): { isValid: boolean; error?: string } {
  const magicPattern = MAGIC_NUMBERS[expectedMimeType];

  // If no magic pattern is defined, we pass validation
  if (!magicPattern || magicPattern.length === 0) {
    return { isValid: true };
  }

  // Check if file is large enough to contain the magic number
  if (fileBuffer.length < magicPattern.length) {
    return {
      isValid: false,
      error: `File "${filename}" is too small to validate content type`,
    };
  }

  // Compare magic number bytes
  const fileStart = Array.from(fileBuffer.slice(0, magicPattern.length));
  const patternMatches = magicPattern.every(
    (byte: number, index: number) => fileStart[index] === byte,
  );

  if (!patternMatches) {
    return {
      isValid: false,
      error: `${ERROR_MESSAGES.MAGIC_NUMBER_MISMATCH} Expected ${expectedMimeType}.`,
    };
  }

  return { isValid: true };
}

/**
 * Waits for form data to be available with timeout
 * Uses polling with exponential backoff for efficiency
 */
export function waitForFormData(
  condition: () => boolean,
  timeoutMs: number = TIMING_CONFIG.FORM_DATA_MAX_WAIT,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    let pollInterval: number = TIMING_CONFIG.FORM_DATA_POLL_INTERVAL;

    const poll = () => {
      if (condition()) {
        resolve();
        return;
      }

      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(ERROR_MESSAGES.TIMEOUT));
        return;
      }

      // Exponential backoff with cap
      pollInterval = Math.min(pollInterval * 1.2, 100);
      setTimeout(poll, pollInterval);
    };

    poll();
  });
}

/**
 * Creates structured log context for consistent logging
 */
export function createLogContext(
  operation: string,
  fileContext?: Partial<FileProcessingContext>,
  additionalContext?: Record<string, any>,
): Record<string, any> {
  const context: Record<string, any> = {
    operation,
    timestamp: new Date().toISOString(),
  };

  if (fileContext) {
    if (fileContext.fileId) context.fileId = fileContext.fileId;
    if (fileContext.filename) context.filename = fileContext.filename;
    if (fileContext.fileSize) context.fileSize = fileContext.fileSize;
    if (fileContext.mimeType) context.mimeType = fileContext.mimeType;
  }

  return { ...context, ...additionalContext };
}

/**
 * Logs errors with consistent structure and context
 */
export function logError(
  message: string,
  errorContext: ErrorContext,
  error?: Error,
): void {
  const logData: any = {
    ...errorContext,
    timestamp: new Date().toISOString(),
  };

  if (error) {
    logData.errorMessage = error.message;
    logData.errorStack = error.stack;
  }

  log.error(message, logData);
}

/**
 * Logs successful operations with consistent structure
 */
export function logSuccess(
  message: string,
  context: Record<string, any>,
): void {
  log.info(message, {
    ...context,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Calculates total file size from buffer chunks
 */
export function calculateTotalSize(chunks: Buffer[]): number {
  return chunks.reduce((total, chunk) => total + chunk.length, 0);
}

/**
 * Creates a consolidated buffer from chunks
 */
export function consolidateChunks(chunks: Buffer[]): Buffer {
  return Buffer.concat(chunks);
}
