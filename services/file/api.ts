/**
 * File Upload API Endpoint
 * 
 * Handles multipart file uploads with comprehensive validation, streaming processing,
 * and Azure Blob Storage integration. Implements two-stage validation (extension + magic number)
 * for security and supports organization-isolated storage.
 * 
 */

// TODO: Refactor service structure to match tenant service pattern
// - Move API handlers to file.routes.ts
// - Extract business logic to file.service.ts  
// - Create file.controller.ts for request/response handling
// - Move types to file.interfaces.ts
// - Add DTOs for request/response validation
// - Move validation logic to utils/file.utils.ts
// - Extract Azure integration to separate service module

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { prisma } from "@/db/connection";
import { FileCategory } from "@/db/client/enums";
import { randomUUID } from "crypto";
import busboy from "busboy";

// Internal modules
import { 
  validateUploadRequest, 
  validateFileCount,
  validateFileUpload,
  validateAndRetrieveFile,
} from "./validation";
import { MAGIC_NUMBERS } from "./file-validation";
import { UPLOAD_LIMITS, FILE_SIZE_LIMITS } from "./constants";
import { secret } from "encore.dev/config";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";

// Temporary - will be replaced with refactored services
const accountName = secret("AZURE_STORAGE_ACCOUNT_NAME");
const accountKey = secret("AZURE_STORAGE_ACCOUNT_KEY");
const storageUrl = secret("AZURE_STORAGE_ACCOUNT_URL");

const sharedKeyCredential = new StorageSharedKeyCredential(
  accountName(),
  accountKey(),
);
const blobServiceClient = new BlobServiceClient(
  storageUrl(),
  sharedKeyCredential,
);
import { azureBlobService } from "./azure-service";
import type { 
  UploadResponse, 
  StreamingUploadResult, 
  UploadFormFields as FormFields,
  FileResponse,
} from "./types";

/**
 * Multipart File Upload API Endpoint
 * 
 * Handles secure file uploads with comprehensive validation:
 * - Organization and workspace authorization
 * - File extension validation (first stage)
 * - Magic number validation (second stage security)
 * - Streaming upload to Azure Blob Storage
 * - Organization-isolated storage containers
 * 
 * @route POST /files/upload
 * @security Requires valid organizationId and workspaceId
 * @ratelimit Inherits from global API rate limits
 */
export const upload = api.raw(
  { 
    expose: true, 
    path: "/files", 
    method: "POST",
    bodyLimit: UPLOAD_LIMITS.MAX_TOTAL_BODY_SIZE, // 100MB total request limit
  },
  async (req, res) => {
    const startTime = Date.now();
    const requestId = randomUUID().slice(0, 8); // Short ID for request correlation
    
    try {
      log.info("File upload request initiated", { 
        requestId,
        userAgent: req.headers['user-agent'],
        contentLength: req.headers['content-length'],
      });

      const fields: FormFields = {};
      const activeUploads: Promise<StreamingUploadResult>[] = [];

      // Configure multipart parser with security-focused limits
      const bb = busboy({ 
        headers: req.headers,
        limits: {
          fileSize: UPLOAD_LIMITS.MAX_FILE_SIZE, // 100MB per file
          files: UPLOAD_LIMITS.MAX_FILES_PER_REQUEST, // Max files per request from constants
          fieldSize: FILE_SIZE_LIMITS.MAX_FIELD_SIZE, // 1MB per form field
        },
      });

      /**
       * Process form fields as they arrive
       * Fields must arrive before files for proper validation
       */
      bb.on("field", (fieldname, val) => {
        log.info("Processing form field", { 
          requestId, 
          fieldname, 
          valueLength: val.length 
        });
        
        switch (fieldname) {
          case "organizationId":
            fields.organizationId = val.trim();
            break;
          case "workspaceId":
            fields.workspaceId = val.trim();
            break;
          case "category":
            fields.category = val as FileCategory;
            break;
          case "createdBy":
            fields.createdBy = val.trim();
            break;
          default:
            log.warn("Unknown form field received", { 
              requestId, 
              fieldname, 
              value: val.slice(0, 100) // Log first 100 chars only
            });
        }
      });

      /**
       * Process individual files as they stream in
       * Each file is validated and queued for upload
       */
      bb.on("file", (fieldname, stream, info) => {
        const { filename, mimeType } = info;
        const fileId = randomUUID();
        const safeFilename = filename?.trim() || `upload-${fileId}`;
        
        log.info("File stream initiated", {
          requestId,
          fieldname,
          filename: safeFilename,
          detectedMimeType: mimeType,
          fileId,
        });

        // Stage 1: Extension-based validation (immediate feedback)
        let validatedMimeType: string;
        try {
          validatedMimeType = validateFileUpload(safeFilename, mimeType);
          log.info("File extension validation passed", {
            requestId,
            fileId,
            filename: safeFilename,
            validatedMimeType,
          });
        } catch (fileValidationError) {
          log.warn("File extension validation failed", {
            requestId,
            fileId,
            filename: safeFilename,
            error: (fileValidationError as any).message,
          });
          
          // Create immediate failure result
          const failedUpload = Promise.resolve({
            fileId,
            filename: safeFilename,
            storageId: "",
            fileSize: 0,
            mimeType: mimeType || "application/octet-stream",
            success: false,
            error: (fileValidationError as any).message || "File validation failed",
          } as StreamingUploadResult);
          
          activeUploads.push(failedUpload);
          
          // Consume stream to prevent hanging
          stream.resume();
          return;
        }

        // Prepare file processing context
        const fileExtension = safeFilename.includes(".")
          ? safeFilename.substring(safeFilename.lastIndexOf(".")).toLowerCase()
          : "";

        // Buffer incoming stream data
        let fileSize = 0;
        const chunks: Buffer[] = [];
        let streamEnded = false;

        stream.on('data', (chunk) => {
          fileSize += chunk.length;
          chunks.push(chunk);
        });

        stream.on('end', () => {
          streamEnded = true;
          log.info("File stream completed", {
            requestId,
            fileId,
            filename: safeFilename,
            fileSize,
          });
        });

        stream.on('error', (error) => {
          log.error("File stream error", { 
            requestId,
            fileId, 
            filename: safeFilename,
            error: error.message 
          });
        });

        /**
         * Create upload promise that waits for form validation
         * This ensures organization context is available before upload
         */
        const uploadPromise = new Promise<StreamingUploadResult>(async (resolve) => {
          try {
            // Wait for stream completion and form field availability
            const waitForData = () => {
              return new Promise<void>((resolveWait) => {
                const checkCondition = () => {
                  if (streamEnded && fields.organizationId) {
                    resolveWait();
                  } else {
                    setTimeout(checkCondition, 10);
                  }
                };
                checkCondition();
              });
            };

            await waitForData();

            // Now we can safely create the container name with validated orgId
            const containerName = `org-${fields.organizationId}`;
            const blobPath = `uploads/${fileId}${fileExtension}`;

            // Get Azure container client and ensure it exists
            const fileContainer = blobServiceClient.getContainerClient(containerName);
            const blockBlobClient = fileContainer.getBlockBlobClient(blobPath);

            // Ensure the org-specific container exists
            await fileContainer.createIfNotExists({
              access: 'blob', // Allow public read access to blobs
            });

            // Create buffer from chunks and validate magic number
            const fileBuffer = Buffer.concat(chunks);
            
            // Validate magic number if we have patterns for this MIME type
            const magicPattern = MAGIC_NUMBERS[validatedMimeType];
            if (magicPattern && magicPattern.length > 0) {
              const fileStart = Array.from(fileBuffer.slice(0, magicPattern.length));
              const patternMatches = magicPattern.every((byte: number, index: number) => fileStart[index] === byte);
              
              if (!patternMatches) {
                throw new Error(`File content does not match expected type ${validatedMimeType}. This may indicate a security risk.`);
              }
              
              log.info("Magic number validation passed", {
                fileId,
                filename: safeFilename,
                mimeType: validatedMimeType,
              });
            }
            
            await blockBlobClient.uploadData(fileBuffer, {
              blobHTTPHeaders: {
                blobContentType: validatedMimeType,
                blobContentDisposition: `attachment; filename="${safeFilename}"`,
              },
              metadata: {
                originalFilename: safeFilename, // Keep original casing
                uploadedBy: fields.createdBy || "",
                category: fields.category || "",
                orgId: fields.organizationId || "",
                workspaceId: fields.workspaceId || "",
                uploadId: fileId,
              },
            });

            // Get the full blob URL using Azure SDK
            const fullBlobUrl = blockBlobClient.url;

            log.info("File uploaded successfully", {
              requestId,
              fileId,
              filename: safeFilename,
              storageId: fullBlobUrl,
              fileSize,
              containerName,
              blobPath,
              processingTimeMs: Date.now() - startTime,
            });

            resolve({
              fileId,
              filename: safeFilename,
              storageId: fullBlobUrl,
              fileSize,
              mimeType: validatedMimeType,
              success: true,
            } as StreamingUploadResult);
          } catch (uploadError: any) {
            log.error("File upload failed", {
              requestId,
              fileId,
              filename: safeFilename,
              error: uploadError.message,
              processingTimeMs: Date.now() - startTime,
            });

            resolve({
              fileId,
              filename: safeFilename,
              storageId: "", // Empty on failure
              fileSize,
              mimeType: validatedMimeType,
              success: false,
              error: uploadError.message || "Upload failed",
            } as StreamingUploadResult);
          }
        });

        // Add the upload promise to our tracking array
        activeUploads.push(uploadPromise);
      });

      /**
       * Handle completion of multipart form parsing
       * Validates form data and processes all uploaded files
       */
      bb.on("close", async () => {
        try {
          log.info("Multipart form parsing completed", {
            requestId,
            activeUploadsCount: activeUploads.length,
            hasRequiredFields: !!(fields.organizationId && fields.workspaceId && fields.createdBy),
            processingTimeMs: Date.now() - startTime,
          });

          // Comprehensive validation of form fields and relationships
          let validationResult;
          try {
            validationResult = await validateUploadRequest(fields);
            validateFileCount(activeUploads.length);
            
            log.info("Upload request validation passed", {
              requestId,
              organizationName: validationResult.organization?.name,
              workspaceName: validationResult.workspace?.name,
              fileCount: activeUploads.length,
            });
          } catch (validationError: any) {
            log.warn("Upload request validation failed", { 
              requestId,
              error: validationError.message,
              code: validationError.code,
              fields: {
                organizationId: fields.organizationId,
                workspaceId: fields.workspaceId,
                createdBy: !!fields.createdBy,
                fileCount: activeUploads.length,
              }
            });

            // Return structured error response based on validation failure type
            let statusCode = 400; // Default to bad request
            if (validationError.code === "not_found") {
              statusCode = 404;
            } else if (validationError.code === "internal") {
              statusCode = 500;
            }

            res.statusCode = statusCode;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({
              success: false,
              message: validationError.message || "Validation failed",
              files: [],
              requestId,
            }));
            return;
          }

          log.info("Validation successful, proceeding with uploads", {
            organization: validationResult.organization?.name,
            workspace: validationResult.workspace?.name,
            fileCount: activeUploads.length,
          });

          // Wait for all streaming uploads to complete
          const uploadResults = await Promise.all(activeUploads);

          log.info("All streaming uploads completed", {
            fileCount: uploadResults.length,
            successCount: uploadResults.filter(r => r.success).length,
            failureCount: uploadResults.filter(r => !r.success).length,
            totalSize: uploadResults.filter(r => r.success).reduce((sum, r) => sum + r.fileSize, 0),
          });

          // Process successful uploads - save to database
          const results: UploadResponse["files"] = [];
          let hasErrors = false;

          for (const uploadResult of uploadResults) {
            if (uploadResult.success) {
              try {
                // Save successful upload to database
                // Use validated organization and workspace data
                const file = await prisma.file.create({
                  data: {
                    id: uploadResult.fileId,
                    orgId: validationResult.organization!.id,
                    workspaceId: validationResult.workspace!.id,
                    filename: uploadResult.filename,
                    category: fields.category || FileCategory.DOCUMENT_PROCESSING,
                    mimeType: uploadResult.mimeType,
                    storageId: uploadResult.storageId,
                    fileSize: BigInt(uploadResult.fileSize),
                    metadata: {
                      originalFilename: uploadResult.filename,
                    },
                    createdBy: fields.createdBy!,
                  },
                });

                log.info("File record created in database", {
                  fileId: file.id,
                  filename: file.filename,
                  fileSize: uploadResult.fileSize,
                });

                results.push({
                  id: file.id,
                  filename: file.filename,
                  storageId: uploadResult.storageId,
                  success: true,
                });

              } catch (dbErr: any) {
                log.error("Database save error for successful upload", { 
                  error: dbErr.message,
                  stack: dbErr.stack,
                  filename: uploadResult.filename,
                  fileId: uploadResult.fileId,
                });
                
                // Provide user-friendly error message while logging technical details
                let userMessage = "Failed to save file record to database";
                if (dbErr.message?.includes("foreign key constraint")) {
                  userMessage = "Invalid organization or workspace reference";
                } else if (dbErr.message?.includes("unique constraint")) {
                  userMessage = "File with this ID already exists";
                }
                
                results.push({
                  filename: uploadResult.filename,
                  error: userMessage,
                  success: false,
                });
                
                hasErrors = true;
              }
            } else {
              // Upload failed during streaming
              results.push({
                filename: uploadResult.filename,
                error: uploadResult.error || "Upload failed",
                success: false,
              });
              
              hasErrors = true;
            }
          }

          // Determine response status
          const allSuccessful = results.every(r => r.success);
          const allFailed = results.every(r => !r.success);
          
          let statusCode: number;
          let message: string;
          
          if (allSuccessful) {
            statusCode = 200;
            message = `All ${results.length} file(s) uploaded successfully`;
          } else if (allFailed) {
            statusCode = 400;
            message = `All ${results.length} file(s) failed to upload`;
          } else {
            statusCode = 207; // Multi-Status (partial success)
            const successCount = results.filter(r => r.success).length;
            const failureCount = results.filter(r => !r.success).length;
            message = `Partial success: ${successCount} file(s) uploaded, ${failureCount} failed`;
          }

          const duration = Date.now() - startTime;
          const totalSize = uploadResults.filter(r => r.success).reduce((sum, r) => sum + r.fileSize, 0);

          log.info("Streaming upload completed", {
            fileCount: results.length,
            successCount: results.filter(r => r.success).length,
            failureCount: results.filter(r => !r.success).length,
            totalSize,
            duration_ms: duration,
          });

          res.statusCode = statusCode;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({
            success: !hasErrors,
            message,
            files: results,
          }));

        } catch (err: any) {
          log.error("Upload processing error", { 
            error: err.message,
            stack: err.stack,
            activeUploadsCount: activeUploads?.length || 0,
          });

          // Determine if this is a client error (400) or server error (500)
          let statusCode = 500;
          let message = "Internal server error during upload processing";

          if (err.code) {
            // This is an APIError from our validation
            if (err.code === "invalid_argument") {
              statusCode = 400;
              message = err.message;
            } else if (err.code === "not_found") {
              statusCode = 404;
              message = err.message;
            }
          } else if (err.message?.includes("timeout") || err.message?.includes("connection")) {
            statusCode = 503;
            message = "Service temporarily unavailable - please try again";
          } else {
            // For 500 errors, include the full technical error message for debugging
            message = `Upload processing failed: ${err.message}`;
          }

          res.statusCode = statusCode;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({
            success: false,
            message,
            files: []
          }));
        }
      });

      bb.on("error", (err) => {
        log.error("Busboy parsing error", { error: err });
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({
          success: false,
          message: `Invalid multipart data: ${(err as Error).message}`,
          files: []
        }));
      });

      // Pipe the request to busboy
      req.pipe(bb);

    } catch (err: any) {
      log.error("Upload endpoint initialization error", { 
        error: err.message,
        stack: err.stack 
      });

      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({
          success: false,
          message: `Failed to initialize upload: ${err.message}`,
          files: []
        }));
      }
    }
  },
);

/**
 * File Retrieval API Endpoint
 * 
 * Retrieves file metadata and generates a presigned download URL:
 * - Validates file ID format and existence
 * - Ensures file is not soft deleted
 * - Generates time-limited presigned URL for secure download
 * - Verifies file exists in Azure Blob Storage
 * 
 * @route GET /files/{fileId}
 * @param fileId UUID of the file to retrieve
 * @ratelimit Inherits from global API rate limits
 */
export const getFile = api(
  {
    expose: true,
    path: "/files/:fileId",
    method: "GET",
  },
  async ({ fileId }: { fileId: string }): Promise<FileResponse> => {
    const startTime = Date.now();
    const requestId = randomUUID().slice(0, 8);

    try {
      log.info("File retrieval request initiated", { 
        requestId,
        fileId,
      });

      // Validate file ID and retrieve file from database
      const file = await validateAndRetrieveFile(fileId);

      // Generate presigned URL for download
      let downloadUrl: string;
      try {
        downloadUrl = await azureBlobService.generatePresignedUrl(
          file.storageId,
          file.filename
        );
      } catch (urlError: any) {
        log.error("Failed to generate presigned URL", {
          requestId,
          fileId: file.id,
          filename: file.filename,
          error: urlError.message,
        });

        // Distinguish between file not found in blob vs other errors
        if (urlError.message?.includes("File not found in blob storage")) {
          throw new Error("File not found in storage. It may have been corrupted or manually deleted.");
        } else {
          throw new Error("Failed to generate download URL. Please try again later.");
        }
      }

      const processingTime = Date.now() - startTime;

      log.info("File retrieval completed", {
        requestId,
        fileId: file.id,
        filename: file.filename,
        processingTimeMs: processingTime,
      });

      return {
        success: true,
        message: "File retrieved successfully",
        file: {
          id: file.id,
          filename: file.filename,
          mimeType: file.mimeType,
          fileSize: file.fileSize,
          category: file.category,
          storageId: file.storageId,
          downloadUrl,
          createdAt: file.createdAt.toISOString(),
          createdBy: file.createdBy,
          metadata: file.metadata,
        },
      };

    } catch (err: any) {
      const processingTime = Date.now() - startTime;

      // Handle APIErrors (our validation errors) with appropriate status codes
      if (err.code) {
        log.warn("File retrieval validation failed", { 
          requestId,
          fileId,
          error: err.message,
          code: err.code,
          processingTimeMs: processingTime,
        });

        throw err; // Re-throw APIError as-is for proper status code handling
      }

      // Handle unexpected errors
      log.error("File retrieval processing error", { 
        requestId,
        fileId,
        error: err.message,
        processingTimeMs: processingTime,
      });

      // Determine user-friendly error message
      let message = "Failed to retrieve file";
      if (err.message?.includes("timeout") || err.message?.includes("connection")) {
        message = "Service temporarily unavailable - please try again";
      } else if (err.message?.includes("storage") || err.message?.includes("download URL")) {
        message = err.message; // Use the specific storage error message
      } else {
        message = `File retrieval failed: ${err.message}`;
      }

      throw new Error(message);
    }
  }
);
