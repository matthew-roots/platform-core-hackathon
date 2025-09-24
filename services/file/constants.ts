/**
 * Upload service configuration constants
 *
 * Centralizes all configuration values for the file upload service
 * to improve maintainability and make tuning easier.
 */

// File size limits
export const FILE_SIZE_LIMITS = {
  /** Maximum size per individual file (100MB) */
  MAX_FILE_SIZE: 100 * 1024 * 1024,
  /** Maximum size for form field values (1MB) */
  MAX_FIELD_SIZE: 1024 * 1024,
} as const;

// Upload limits
export const UPLOAD_LIMITS = {
  /** Maximum number of files per upload request */
  MAX_FILES_PER_REQUEST: 10,
  /** Maximum size per individual file (100MB) */
  MAX_FILE_SIZE: 100 * 1024 * 1024,
  /** Total request body size limit (100MB) */
  MAX_TOTAL_BODY_SIZE: 100 * 1024 * 1024,
} as const;

// Timing configuration
export const TIMING_CONFIG = {
  /** Polling interval for waiting on form data (ms) */
  FORM_DATA_POLL_INTERVAL: 10,
  /** Maximum time to wait for form data (ms) */
  FORM_DATA_MAX_WAIT: 30000,
} as const;

// Azure Blob Storage configuration
export const AZURE_CONFIG = {
  /** Blob container access level */
  CONTAINER_ACCESS_LEVEL: "blob",
  /** Container name prefix for organizations */
  ORGANIZATION_CONTAINER_PREFIX: "organization-",
  /** Path prefix within containers for uploads */
  UPLOAD_PATH_PREFIX: "uploads",
  /** Presigned URL expiration time in minutes */
  PRESIGNED_URL_EXPIRY_MINUTES: 15,
} as const;

// Error messages
export const ERROR_MESSAGES = {
  VALIDATION_FAILED: "Validation failed",
  UPLOAD_FAILED: "Upload failed",
  STREAM_ERROR: "Stream processing error",
  TIMEOUT: "Request timed out",
  MAGIC_NUMBER_MISMATCH:
    "File content does not match expected type. This may indicate a security risk.",
} as const;

// Logging contexts
export const LOG_CONTEXTS = {
  UPLOAD_START: "upload_start",
  FILE_PROCESSING: "file_processing",
  VALIDATION: "validation",
  STREAM_ERROR: "stream_error",
  UPLOAD_SUCCESS: "upload_success",
  UPLOAD_FAILURE: "upload_failure",
  FILE_RETRIEVAL: "file_retrieval",
} as const;
