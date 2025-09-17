/**
 * File Routes - API Endpoint Definitions
 * 
 * Defines HTTP routes for file operations using Encore's API framework.
 * Routes delegate to the controller layer for request processing.
 */

import { api } from "encore.dev/api";
import { FileController } from "./file.controller";
import type { UploadFileDto } from "./dto/upload-file.dto";
import type { GetFileDto } from "./dto/get-file.dto";
import type { GetFileResponseDto } from "./dto/file-response.dto";

/**
 * Upload files endpoint
 * Handles multipart file uploads with validation and Azure storage
 */
export const uploadFiles = api.raw(
    {
        expose: true,
        method: "POST",
        path: "/files",
        bodyLimit: 104857600, // 100MB total request limit
    },
    async (req, res) => {
        try {
            // For raw API endpoints, form data is extracted via multipart parsing
            // The service layer handles the actual form field extraction
            // We'll pass minimal data here and let the service handle validation
            const uploadData: UploadFileDto = {
                organizationId: "", // Will be extracted from form fields
                workspaceId: "",    // Will be extracted from form fields
                category: undefined,
                createdBy: undefined,
            };

            const result = await FileController.uploadFiles(uploadData, req);

            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(result));

        } catch (error: any) {
            let statusCode = 500;
            let message = "Internal server error";

            if (error.code) {
                switch (error.code) {
                    case "invalid_argument":
                        statusCode = 400;
                        message = error.message;
                        break;
                    case "not_found":
                        statusCode = 404;
                        message = error.message;
                        break;
                    case "unauthenticated":
                        statusCode = 401;
                        message = "Authentication required";
                        break;
                    case "permission_denied":
                        statusCode = 403;
                        message = "Access denied";
                        break;
                    default:
                        statusCode = 500;
                        message = "Upload failed";
                }
            }

            res.statusCode = statusCode;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({
                success: false,
                message,
                files: [],
            }));
        }
    }
);

/**
 * Get file endpoint
 * Retrieves file metadata and generates presigned download URL
 */
export const getFile = api<GetFileDto, GetFileResponseDto>(
    {
        expose: true,
        method: "GET",
        path: "/files/:fileId",
    },
    FileController.getFile
);
