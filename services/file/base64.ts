/**
 * Simple Base64 File Upload Service - Demo Only
 *
 * Simplified file upload endpoint that accepts base64 encoded files
 * and uploads them to Azure Blob Storage with Prisma database record.
 */

import { api } from "encore.dev/api";
import { secret } from "encore.dev/config";
import { randomUUID } from "crypto";
import { BlobServiceClient, StorageSharedKeyCredential } from "@azure/storage-blob";
import { prisma } from "@/db/connection";
import { FileCategory } from "@/db/client/enums";

// Azure configuration from existing secrets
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

// Hardcoded values from environment for demo
const createdBy = process.env.CREATED_BY || "123e4567-e89b-12d3-a456-426614174000";

// Input interface
interface Base64UploadRequest {
  filename: string;
  mimeType: string;
  organizationId: string;
  workspaceId: string;
  fileData: string;
}

// Response interface
interface Base64UploadResponse {
  success: boolean;
  message: string;
  file?: {
    id: string;
    organizationId: string;
    workspaceId: string;
    filename: string;
    category: string;
    mimeType: string;
    storageId: string;
    fileSize: string;
    metadata: any;
    createdAt: string;
    createdBy: string;
  };
  error?: string;
}

/**
 * Simple base64 file upload endpoint
 */
export const base64Upload = api(
  {
    expose: true,
    method: "POST",
    path: "/base64-upload",
  },
  async (request: Base64UploadRequest): Promise<Base64UploadResponse> => {
    try {
      // Basic validation
      if (!request.filename || !request.mimeType || !request.organizationId || !request.workspaceId || !request.fileData) {
        throw new Error("Missing required fields");
      }

      // Generate file ID and create safe filename
      const fileId = randomUUID();
      const fileExtension = request.filename.includes('.')
        ? request.filename.substring(request.filename.lastIndexOf('.'))
        : '';

      // Decode base64 data
      const fileBuffer = Buffer.from(request.fileData, 'base64');
      const fileSize = fileBuffer.length;

      // Upload to Azure Blob Storage
      const containerName = request.organizationId;
      const blobPath = `uploads/${fileId}${fileExtension}`;

      const fileContainer = blobServiceClient.getContainerClient(containerName);
      const blockBlobClient = fileContainer.getBlockBlobClient(blobPath);

      // Create container if it doesn't exist
      await fileContainer.createIfNotExists({
        access: "blob",
      });

      // Upload the file
      await blockBlobClient.uploadData(fileBuffer, {
        blobHTTPHeaders: {
          blobContentType: request.mimeType,
          blobContentDisposition: `attachment; filename="${request.filename}"`,
        },
        metadata: {
          originalFilename: request.filename,
          uploadedBy: createdBy,
          category: FileCategory.DOCUMENT_PROCESSING,
          organizationId: request.organizationId,
          workspaceId: request.workspaceId,
          uploadId: fileId,
        },
      });

      const storageId = blockBlobClient.url;

      // Create Prisma record
      const file = await prisma.file.create({
        data: {
          id: fileId,
          organizationId: request.organizationId,
          workspaceId: request.workspaceId,
          filename: request.filename,
          category: FileCategory.DOCUMENT_PROCESSING,
          mimeType: request.mimeType,
          storageId: storageId,
          fileSize: BigInt(fileSize),
          metadata: {
            originalFilename: request.filename,
          },
          createdBy: createdBy,
        },
      });

      // Return the created file record
      return {
        success: true,
        message: "File uploaded successfully",
        file: {
          id: file.id,
          organizationId: file.organizationId,
          workspaceId: file.workspaceId,
          filename: file.filename,
          category: file.category,
          mimeType: file.mimeType,
          storageId: file.storageId,
          fileSize: file.fileSize.toString(),
          metadata: file.metadata,
          createdAt: file.createdAt.toISOString(),
          createdBy: file.createdBy,
        }
      };

    } catch (error: any) {
      return {
        success: false,
        message: "Upload failed: " + error.message,
        error: error.message
      };
    }
  }
);
