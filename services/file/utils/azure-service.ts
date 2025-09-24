/**
 * Azure Blob Storage service for file uploads
 *
 * Handles all Azure-specific operations including container management,
 * blob uploads, and URL generation. Abstracted for better testability
 * and separation of concerns.
 */

import {
  BlobServiceClient,
  StorageSharedKeyCredential,
  ContainerClient,
  BlockBlobClient,
  BlobSASPermissions,
  generateBlobSASQueryParameters,
} from "@azure/storage-blob";
import { secret } from "encore.dev/config";
import type { BlobConfig, UploadMetadata } from "../file.interfaces";
import { AZURE_CONFIG } from "../constants";
import { logError, logSuccess } from "./file.utils";

// Azure Blob Storage secrets (must be declared at module level)
const accountName = secret("AZURE_STORAGE_ACCOUNT_NAME");
const accountKey = secret("AZURE_STORAGE_ACCOUNT_KEY");
const storageUrl = secret("AZURE_STORAGE_ACCOUNT_URL");

/**
 * Azure Blob Storage service singleton
 */
class AzureBlobService {
  private blobServiceClient: BlobServiceClient;

  constructor() {
    // Initialize Azure Blob Storage client
    const sharedKeyCredential = new StorageSharedKeyCredential(
      accountName(),
      accountKey(),
    );

    this.blobServiceClient = new BlobServiceClient(
      storageUrl(),
      sharedKeyCredential,
    );
  }

  /**
   * Ensures an organization container exists
   */
  async ensureContainerExists(containerName: string): Promise<ContainerClient> {
    const containerClient =
      this.blobServiceClient.getContainerClient(containerName);

    try {
      await containerClient.createIfNotExists({
        access: AZURE_CONFIG.CONTAINER_ACCESS_LEVEL as any,
      });

      return containerClient;
    } catch (error) {
      logError(
        "Failed to create or access container",
        {
          operation: "ensure_container",
          error: (error as Error).message,
          containerName,
        },
        error as Error,
      );
      throw error;
    }
  }

  /**
   * Generates a presigned URL for file download
   */
  async generatePresignedUrl(
    storageId: string,
    filename: string,
  ): Promise<string> {
    try {
      // Use Azure SDK to create a blob client directly from the URL
      // This handles URL parsing automatically for both local and cloud storage
      const blockBlobClient = new BlockBlobClient(
        storageId,
        new StorageSharedKeyCredential(accountName(), accountKey()),
      );

      // Check if blob exists
      const exists = await blockBlobClient.exists();
      if (!exists) {
        throw new Error(`File not found in blob storage`);
      }

      // Generate SAS token
      const expiryDate = new Date();
      expiryDate.setMinutes(
        expiryDate.getMinutes() + AZURE_CONFIG.PRESIGNED_URL_EXPIRY_MINUTES,
      );

      const sasToken = generateBlobSASQueryParameters(
        {
          containerName: blockBlobClient.containerName,
          blobName: blockBlobClient.name,
          permissions: BlobSASPermissions.parse("r"), // Read-only permission
          expiresOn: expiryDate,
        },
        new StorageSharedKeyCredential(accountName(), accountKey()),
      );

      const presignedUrl = `${blockBlobClient.url}?${sasToken}`;

      logSuccess("Presigned URL generated", {
        operation: "generate_presigned_url",
        filename,
        expiryMinutes: AZURE_CONFIG.PRESIGNED_URL_EXPIRY_MINUTES,
      });

      return presignedUrl;
    } catch (error) {
      logError(
        "Failed to generate presigned URL",
        {
          operation: "generate_presigned_url",
          storageId,
          filename,
          error: (error as Error).message,
        },
        error as Error,
      );
      throw error;
    }
  }

  /**
   * Uploads file buffer to Azure Blob Storage
   */
  async uploadFile(
    blobConfig: BlobConfig,
    fileBuffer: Buffer,
    metadata: UploadMetadata,
    mimeType: string,
  ): Promise<string> {
    try {
      // Ensure container exists
      const containerClient = await this.ensureContainerExists(
        blobConfig.containerName,
      );

      // Get blob client
      const blockBlobClient = containerClient.getBlockBlobClient(
        blobConfig.blobPath,
      );

      // Upload file with metadata and headers
      await blockBlobClient.uploadData(fileBuffer, {
        blobHTTPHeaders: {
          blobContentType: mimeType,
          blobContentDisposition: `attachment; filename="${metadata.originalFilename}"`,
        },
        metadata: {
          originalFilename: metadata.originalFilename,
          uploadedBy: metadata.uploadedBy,
          category: metadata.category,
          organizationId: metadata.organizationId,
          workspaceId: metadata.workspaceId,
          uploadId: metadata.uploadId,
        },
      });

      // Get the full blob URL
      const fullBlobUrl = blockBlobClient.url;

      logSuccess("File uploaded to Azure Blob Storage", {
        operation: "azure_upload",
        fileId: metadata.uploadId,
        filename: metadata.originalFilename,
        storageId: fullBlobUrl,
        fileSize: fileBuffer.length,
        containerName: blobConfig.containerName,
        blobPath: blobConfig.blobPath,
      });

      return fullBlobUrl;
    } catch (error) {
      logError(
        "Azure blob upload failed",
        {
          operation: "azure_upload",
          fileId: metadata.uploadId,
          filename: metadata.originalFilename,
          error: (error as Error).message,
          containerName: blobConfig.containerName,
          blobPath: blobConfig.blobPath,
        },
        error as Error,
      );
      throw error;
    }
  }
}

// Export singleton instance
export const azureBlobService = new AzureBlobService();
