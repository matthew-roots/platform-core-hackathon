/**
 * File Controller - Request/Response Handling Layer
 * 
 * Handles HTTP request processing, authentication, authorization,
 * and response formatting for file operations.
 */

import log from "encore.dev/log";
// import { getAuthDataOrThrow } from "@/auth/utils/check-access"; // TODO: Re-enable when auth is required
import { fileService } from "./file.service";
import type { UploadFileDto } from "./dto/upload-file.dto";
import type { GetFileDto } from "./dto/get-file.dto";
import type { UploadFileResponseDto, GetFileResponseDto } from "./dto/file-response.dto";

export class FileController {
    /**
     * Handle file upload requests
     */
    static async uploadFiles(uploadData: UploadFileDto, request: any): Promise<UploadFileResponseDto> {
        try {
            log.info("File upload controller invoked", {
                organizationId: uploadData.organizationId,
                workspaceId: uploadData.workspaceId,
                hasCreatedBy: !!uploadData.createdBy,
            });

            // Get authentication data (optional for file upload)
            // const authData = getAuthDataOrThrow();

            // For now, use the createdBy from the form data or a default value
            // TODO: Implement proper authentication and user validation

            // Enhance upload data with authenticated user if not provided
            const enhancedUploadData = {
                ...uploadData,
                createdBy: uploadData.createdBy || "system", // Use form data or default
            };

            // TODO: Add permission checks here
            // - Check if user has access to the organization
            // - Check if user has upload permissions for the workspace
            // - Validate file category permissions

            // Delegate to service layer
            const result = await fileService.uploadFiles(enhancedUploadData, request);

            log.info("File upload completed", {
                organizationId: uploadData.organizationId,
                workspaceId: uploadData.workspaceId,
                fileCount: result.files.length,
                successCount: result.files.filter(f => f.success).length,
            });

            return result;

        } catch (error: any) {
            log.error("File upload controller error", {
                organizationId: uploadData.organizationId,
                workspaceId: uploadData.workspaceId,
                error: error.message,
            });
            throw error;
        }
    }

    /**
     * Handle file retrieval requests
     */
    static async getFile(params: GetFileDto): Promise<GetFileResponseDto> {
        try {
            log.info("File retrieval controller invoked", {
                fileId: params.fileId,
            });

            // Get authentication data (optional for file retrieval)
            // const authData = getAuthDataOrThrow();

            // TODO: Add permission checks here if authentication is enabled
            // - Check if user has access to the file
            // - Check if user has read permissions for the organization/workspace
            // - Validate file access based on user's organization membership

            // Delegate to service layer
            const result = await fileService.getFile(params);

            log.info("File retrieval completed", {
                fileId: params.fileId,
                filename: result.file.filename,
                // userId: authData.userID,
            });

            return result;

        } catch (error: any) {
            log.error("File retrieval controller error", {
                fileId: params.fileId,
                error: error.message,
            });
            throw error;
        }
    }
}
