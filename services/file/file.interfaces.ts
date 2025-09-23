/**
 * File service interfaces and business domain types
 */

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
    organizationId: string;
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
export interface UploadFormFields {
    organizationId?: string;
    workspaceId?: string;
    category?: string;
    createdBy?: string;
}
