import { APIError, ErrCode } from "encore.dev/api";
import log from "encore.dev/log";
import { prisma } from "@/db/connection";
import { FileCategory } from "@/db/client/enums";
import { validateAndGetMimeType } from "./file-validation";
import { UPLOAD_LIMITS } from "../constants";

export interface UploadValidationFields {
  organizationId?: string;
  workspaceId?: string;
  category?: FileCategory;
  createdBy?: string;
}

export interface ValidationResult {
  isValid: boolean;
  organization?: {
    id: string;
    name: string;
  };
  workspace?: {
    id: string;
    organizationId: string;
    name: string;
  };
}

/**
 * Validates upload request fields and relationships
 * Throws APIError with appropriate status codes for different validation failures
 */
export async function validateUploadRequest(
  fields: UploadValidationFields,
): Promise<ValidationResult> {
  const logger = log.with({
    organizationId: fields.organizationId,
    workspaceId: fields.workspaceId,
    createdBy: fields.createdBy,
  });

  logger.info("Starting upload validation");

  // Validate required fields
  if (!fields.organizationId) {
    throw new APIError(ErrCode.InvalidArgument, "organizationId is required");
  }

  if (!fields.workspaceId) {
    throw new APIError(ErrCode.InvalidArgument, "workspaceId is required");
  }

  if (!fields.createdBy) {
    throw new APIError(ErrCode.InvalidArgument, "createdBy is required");
  }

  // Validate UUID format for organizationId
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(fields.organizationId)) {
    throw new APIError(
      ErrCode.InvalidArgument,
      "organizationId must be a valid UUID",
    );
  }

  // Validate UUID format for workspaceId
  if (!uuidRegex.test(fields.workspaceId)) {
    throw new APIError(
      ErrCode.InvalidArgument,
      "workspaceId must be a valid UUID",
    );
  }

  // Validate UUID format for createdBy
  if (!uuidRegex.test(fields.createdBy)) {
    throw new APIError(
      ErrCode.InvalidArgument,
      "createdBy must be a valid UUID",
    );
  }

  // Validate category if provided
  if (
    fields.category &&
    !Object.values(FileCategory).includes(fields.category)
  ) {
    throw new APIError(
      ErrCode.InvalidArgument,
      `Invalid category. Must be one of: ${Object.values(FileCategory).join(", ")}`,
    );
  }

  try {
    // Validate organization exists
    const organization = await prisma.organization.findUnique({
      where: { id: fields.organizationId },
      select: { id: true, name: true },
    });

    if (!organization) {
      logger.warn("Organization not found", {
        organizationId: fields.organizationId,
      });
      throw new APIError(
        ErrCode.NotFound,
        `Organization with ID ${fields.organizationId} not found`,
      );
    }

    // Validate workspace exists
    const workspace = await prisma.workspace.findUnique({
      where: { id: fields.workspaceId },
      select: { id: true, organizationId: true, name: true },
    });

    if (!workspace) {
      logger.warn("Workspace not found", { workspaceId: fields.workspaceId });
      throw new APIError(
        ErrCode.NotFound,
        `Workspace with ID ${fields.workspaceId} not found`,
      );
    }

    // Validate workspace belongs to organization
    if (workspace.organizationId !== fields.organizationId) {
      logger.warn("Workspace does not belong to organization", {
        workspaceId: fields.workspaceId,
        workspaceOrganizationId: workspace.organizationId,
        requestedOrganizationId: fields.organizationId,
      });
      throw new APIError(
        ErrCode.InvalidArgument,
        `Workspace ${fields.workspaceId} does not belong to organization ${fields.organizationId}`,
      );
    }

    logger.info("Upload validation completed successfully", {
      organizationName: organization.name,
      workspaceName: workspace.name,
    });

    return {
      isValid: true,
      organization,
      workspace,
    };
  } catch (error: any) {
    // Re-throw APIErrors as-is (these are our intentional validation errors)
    if (error.code) {
      throw error;
    }

    // Handle unexpected database errors
    logger.error("Database error during validation", {
      error: error.message,
      organizationId: fields.organizationId,
      workspaceId: fields.workspaceId,
    });

    // Convert database errors to user-friendly messages
    if (error.message?.includes("invalid input syntax for type uuid")) {
      throw new APIError(
        ErrCode.InvalidArgument,
        "One or more IDs are not valid UUIDs",
      );
    }

    // For any other database errors, throw as internal error
    throw new APIError(ErrCode.Internal, "Database validation error occurred");
  }
}

/**
 * Validates file count requirements
 */
export function validateFileCount(fileCount: number): void {
  if (fileCount === 0) {
    throw new APIError(
      ErrCode.InvalidArgument,
      "At least one file is required",
    );
  }

  if (fileCount > UPLOAD_LIMITS.MAX_FILES_PER_REQUEST) {
    throw new APIError(
      ErrCode.InvalidArgument,
      `Too many files. Maximum ${UPLOAD_LIMITS.MAX_FILES_PER_REQUEST} files allowed`,
    );
  }
}

/**
 * Validates individual file properties including format support
 */
export function validateFileUpload(
  filename: string,
  detectedMimeType?: string,
): string {
  if (!filename || filename.trim() === "") {
    throw new APIError(ErrCode.InvalidArgument, "Filename cannot be empty");
  }

  // Validate file format and get correct MIME type
  const mimeType = validateAndGetMimeType(filename, detectedMimeType);

  return mimeType;
}

/**
 * Validates individual file size
 */
export function validateFileSize(fileSize: number, filename?: string): void {
  if (fileSize > UPLOAD_LIMITS.MAX_FILE_SIZE) {
    const maxSizeMB = Math.round(UPLOAD_LIMITS.MAX_FILE_SIZE / (1024 * 1024));
    const fileSizeMB = Math.round(fileSize / (1024 * 1024));

    throw new APIError(
      ErrCode.InvalidArgument,
      `File ${filename ? `'${filename}' ` : ""}is too large (${fileSizeMB}MB). Maximum file size is ${maxSizeMB}MB`,
    );
  }
}

/**
 * Validates file ID format and retrieves file from database
 */
export async function validateAndRetrieveFile(fileId: string) {
  const logger = log.with({ fileId });

  // Validate UUID format for fileId
  // TODO: Consider using a proper UUID validation library (e.g., uuid package) for more robust validation
  // Current regex is relaxed to accept any valid hexadecimal UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(fileId)) {
    throw new APIError(ErrCode.InvalidArgument, "fileId must be a valid UUID");
  }

  try {
    // Retrieve file from database
    const file = await prisma.file.findUnique({
      where: { id: fileId },
      select: {
        id: true,
        filename: true,
        mimeType: true,
        fileSize: true,
        category: true,
        storageId: true,
        metadata: true,
        createdAt: true,
        createdBy: true,
        deletedAt: true,
      },
    });

    if (!file) {
      logger.warn("File not found", { fileId });
      throw new APIError(ErrCode.NotFound, `File with ID ${fileId} not found`);
    }

    // Check if file is soft deleted
    if (file.deletedAt) {
      logger.warn("Access attempt to deleted file", {
        fileId,
        deletedAt: file.deletedAt,
      });
      throw new APIError(
        ErrCode.InvalidArgument,
        "File has been deleted and is no longer available",
      );
    }

    return {
      ...file,
      fileSize: Number(file.fileSize), // Convert BigInt to number for response
    };
  } catch (error: any) {
    // Re-throw APIErrors as-is (these are our intentional validation errors)
    if (error.code) {
      throw error;
    }

    // Handle unexpected database errors
    logger.error("Database error during file retrieval", {
      error: error.message,
      fileId,
    });

    // Convert database errors to user-friendly messages
    if (error.message?.includes("invalid input syntax for type uuid")) {
      throw new APIError(
        ErrCode.InvalidArgument,
        "File ID is not a valid UUID",
      );
    }

    // For any other database errors, throw as internal error
    throw new APIError(ErrCode.Internal, "Database retrieval error occurred");
  }
}
