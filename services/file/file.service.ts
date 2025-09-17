/**
 * File Service - Business Logic Layer
 * 
 * Contains core business logic for file operations including upload processing,
 * validation orchestration, Azure integration, and database operations.
 */

import log from "encore.dev/log";
import { randomUUID } from "crypto";
import { APIError, ErrCode } from "encore.dev/api";
import { prisma } from "@/db/connection";
import { FileCategory } from "@/db/client/enums";
import { BlobServiceClient, StorageSharedKeyCredential } from "@azure/storage-blob";
import { secret } from "encore.dev/config";
import busboy from "busboy";

// Internal modules
import {
    validateUploadRequest,
    validateFileCount,
    validateFileUpload,
    validateAndRetrieveFile,
} from "./utils/validation";
import { MAGIC_NUMBERS } from "./utils/file-validation";
import { UPLOAD_LIMITS, FILE_SIZE_LIMITS } from "./constants";
import { createSafeFilename, extractFileExtension } from "./utils/file.utils";

// Types
import type {
    StreamingUploadResult,
    UploadFormFields,
} from "./file.interfaces";
import type { UploadFileDto } from "./dto/upload-file.dto";
import type { GetFileDto } from "./dto/get-file.dto";
import type { UploadFileResponseDto, GetFileResponseDto } from "./dto/file-response.dto";

// Azure configuration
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

/**
 * Azure service integration
 */
class AzureBlobService {
    async generatePresignedUrl(storageId: string, filename: string): Promise<string> {
        try {
            const url = new URL(storageId);
            const pathParts = url.pathname.split('/').filter(part => part.length > 0);

            // For Azurite, skip the account name (devstoreaccount1) and get the actual container
            const containerName = pathParts.length > 1 ? pathParts[1] : pathParts[0];
            const blobPath = pathParts.slice(2).join('/');

            log.info("Parsing storage URL", {
                storageId,
                pathParts,
                containerName,
                blobPath,
            });

            const containerClient = blobServiceClient.getContainerClient(containerName);
            const blockBlobClient = containerClient.getBlockBlobClient(blobPath);

            const exists = await blockBlobClient.exists();
            if (!exists) {
                throw new Error("File not found in blob storage");
            }

            return blockBlobClient.url;
        } catch (error: any) {
            log.error("Failed to generate presigned URL", {
                storageId,
                filename,
                error: error.message,
            });
            throw error;
        }
    }
}

const azureBlobService = new AzureBlobService();

/**
 * Helper functions for file processing
 */

async function uploadToAzure(
    containerName: string,
    blobPath: string,
    chunks: Buffer[],
    validatedMimeType: string,
    safeFilename: string,
    fields: UploadFormFields,
    fileId: string
): Promise<string> {
    const fileContainer = blobServiceClient.getContainerClient(containerName);
    const blockBlobClient = fileContainer.getBlockBlobClient(blobPath);

    await fileContainer.createIfNotExists({
        access: 'blob',
    });

    const fileBuffer = Buffer.concat(chunks);

    await blockBlobClient.uploadData(fileBuffer, {
        blobHTTPHeaders: {
            blobContentType: validatedMimeType,
            blobContentDisposition: `attachment; filename="${safeFilename}"`,
        },
        metadata: {
            originalFilename: safeFilename,
            uploadedBy: fields.createdBy || "",
            category: fields.category?.toString() || "",
            orgId: fields.organizationId || "",
            workspaceId: fields.workspaceId || "",
            uploadId: fileId,
        },
    });

    return blockBlobClient.url;
}

async function validateMagicNumber(
    chunks: Buffer[],
    validatedMimeType: string,
    safeFilename: string,
    fileId: string
): Promise<void> {
    const fileBuffer = Buffer.concat(chunks);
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
}

async function processUploadResults(
    uploadResults: StreamingUploadResult[],
    validationResult: any,
    fields: UploadFormFields
): Promise<UploadFileResponseDto> {
    const results = [];
    let hasErrors = false;

    for (const uploadResult of uploadResults) {
        if (uploadResult.success) {
            try {
                const file = await prisma.file.create({
                    data: {
                        id: uploadResult.fileId,
                        orgId: validationResult.organization!.id,
                        workspaceId: validationResult.workspace!.id,
                        filename: uploadResult.filename,
                        category: (fields.category as FileCategory) || FileCategory.DOCUMENT_PROCESSING,
                        mimeType: uploadResult.mimeType,
                        storageId: uploadResult.storageId,
                        fileSize: BigInt(uploadResult.fileSize),
                        metadata: {
                            originalFilename: uploadResult.filename,
                        },
                        createdBy: fields.createdBy!,
                    },
                });

                results.push({
                    id: file.id,
                    filename: file.filename,
                    storageId: file.storageId,
                    success: true,
                });
            } catch (dbError: any) {
                log.error("Database save failed for uploaded file", {
                    fileId: uploadResult.fileId,
                    error: dbError.message,
                });

                results.push({
                    filename: uploadResult.filename,
                    success: false,
                    error: "Failed to save file record",
                });
                hasErrors = true;
            }
        } else {
            results.push({
                filename: uploadResult.filename,
                success: false,
                error: uploadResult.error,
            });
            hasErrors = true;
        }
    }

    const successCount = results.filter(r => r.success).length;
    let message = `Upload completed: ${successCount} of ${results.length} files processed successfully`;

    if (hasErrors) {
        message += ". Some files failed - check individual file results for details.";
    }

    return {
        success: !hasErrors || successCount > 0,
        message,
        files: results,
    };
}

/**
 * File service implementation
 */
export const fileService = {
    /**
     * Upload files with streaming processing and validation
     */
    async uploadFiles(uploadData: UploadFileDto, request: any): Promise<UploadFileResponseDto> {
        const requestId = randomUUID().slice(0, 8);

        try {
            log.info("File upload request initiated", {
                requestId,
                organizationId: uploadData.organizationId,
                workspaceId: uploadData.workspaceId,
            });

            const fields: UploadFormFields = {
                organizationId: uploadData.organizationId,
                workspaceId: uploadData.workspaceId,
                category: uploadData.category?.toString(),
                createdBy: uploadData.createdBy,
            };

            const activeUploads: Promise<StreamingUploadResult>[] = [];

            // Configure multipart parser
            const bb = busboy({
                headers: request.headers,
                limits: {
                    fileSize: UPLOAD_LIMITS.MAX_FILE_SIZE,
                    files: UPLOAD_LIMITS.MAX_FILES_PER_REQUEST,
                    fieldSize: FILE_SIZE_LIMITS.MAX_FIELD_SIZE,
                },
            });

            // Process form fields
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
                        fields.category = val;
                        break;
                    case "createdBy":
                        fields.createdBy = val.trim();
                        break;
                    default:
                        log.warn("Unknown form field received", {
                            requestId,
                            fieldname,
                        });
                }
            });

            // Process files
            bb.on("file", (fieldname, stream, info) => {
                const { filename, mimeType } = info;
                const fileId = randomUUID();
                const safeFilename = createSafeFilename(filename, fileId);

                log.info("File stream initiated", {
                    requestId,
                    fieldname,
                    filename: safeFilename,
                    detectedMimeType: mimeType,
                    fileId,
                });

                // Stage 1: Extension-based validation
                let validatedMimeType: string;
                try {
                    validatedMimeType = validateFileUpload(safeFilename, mimeType);
                } catch (fileValidationError) {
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
                    stream.resume();
                    return;
                }

                const fileExtension = extractFileExtension(safeFilename);
                let fileSize = 0;
                const chunks: Buffer[] = [];
                let streamEnded = false;

                stream.on('data', (chunk) => {
                    fileSize += chunk.length;
                    chunks.push(chunk);
                });

                stream.on('end', () => {
                    streamEnded = true;
                });

                stream.on('error', (error) => {
                    log.error("File stream error", {
                        requestId,
                        fileId,
                        filename: safeFilename,
                        error: error.message
                    });
                });

                // Create upload promise
                const uploadPromise = new Promise<StreamingUploadResult>(async (resolve) => {
                    try {
                        // Wait for stream completion using a proper event-based approach
                        const waitForStream = () => {
                            return new Promise<void>((resolveStream) => {
                                if (streamEnded && fields.organizationId) {
                                    resolveStream();
                                } else {
                                    const checkCondition = () => {
                                        if (streamEnded && fields.organizationId) {
                                            resolveStream();
                                        } else {
                                            setTimeout(checkCondition, 10);
                                        }
                                    };
                                    checkCondition();
                                }
                            });
                        };

                        await waitForStream();

                        const containerName = `org-${fields.organizationId}`;
                        const blobPath = `uploads/${fileId}${fileExtension}`;

                        // Upload to Azure
                        const storageId = await uploadToAzure(
                            containerName,
                            blobPath,
                            chunks,
                            validatedMimeType,
                            safeFilename,
                            fields,
                            fileId
                        );

                        // Validate magic number
                        await validateMagicNumber(chunks, validatedMimeType, safeFilename, fileId);

                        resolve({
                            fileId,
                            filename: safeFilename,
                            storageId,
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
                        });

                        resolve({
                            fileId,
                            filename: safeFilename,
                            storageId: "",
                            fileSize,
                            mimeType: validatedMimeType,
                            success: false,
                            error: uploadError.message || "Upload failed",
                        } as StreamingUploadResult);
                    }
                });

                activeUploads.push(uploadPromise);
            });

            // Handle completion
            return new Promise((resolve, reject) => {
                bb.on("close", async () => {
                    try {
                        // Validate request
                        const validationFields = {
                            organizationId: fields.organizationId,
                            workspaceId: fields.workspaceId,
                            category: fields.category as FileCategory,
                            createdBy: fields.createdBy,
                        };
                        const validationResult = await validateUploadRequest(validationFields);
                        validateFileCount(activeUploads.length);

                        // Wait for all uploads
                        const uploadResults = await Promise.all(activeUploads);

                        // Save to database and prepare response
                        const response = await processUploadResults(uploadResults, validationResult, fields);
                        resolve(response);
                    } catch (error: any) {
                        reject(error);
                    }
                });

                request.pipe(bb);
            });

        } catch (error: any) {
            log.error("File upload processing error", {
                requestId,
                error: error.message,
            });
            throw new APIError(ErrCode.Internal, `Upload failed: ${error.message}`);
        }
    },

    /**
     * Retrieve file with presigned download URL
     */
    async getFile(params: GetFileDto): Promise<GetFileResponseDto> {
        const requestId = randomUUID().slice(0, 8);

        try {
            log.info("File retrieval request initiated", {
                requestId,
                fileId: params.fileId,
            });

            // Validate and retrieve file
            const file = await validateAndRetrieveFile(params.fileId);

            // Generate presigned URL
            const downloadUrl = await azureBlobService.generatePresignedUrl(
                file.storageId,
                file.filename
            );

            log.info("File retrieval completed", {
                requestId,
                fileId: file.id,
                filename: file.filename,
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

        } catch (error: any) {
            if (error.code) {
                log.warn("File retrieval validation failed", {
                    requestId,
                    fileId: params.fileId,
                    error: error.message,
                    code: error.code,
                });
                throw error;
            }

            log.error("File retrieval processing error", {
                requestId,
                fileId: params.fileId,
                error: error.message,
            });

            throw new APIError(ErrCode.Internal, `File retrieval failed: ${error.message}`);
        }
    },
};
