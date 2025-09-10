import { api } from "encore.dev/api";
import { secret } from "encore.dev/config";
import log from "encore.dev/log";
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { prisma } from "@/db/connection";
import { FileCategory, FileStatus } from "@/db/client/enums";
import { randomUUID } from "crypto";
import { createHash } from "crypto";

// Initialize Azure Blob Storage client for Azurite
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

interface UploadRequest {
  filename: string;
  fileData: string;
  mimeType?: string;
  organizationId: string;
  workspaceId: string;
  category?: FileCategory;
}

interface UploadResponse {
  success: boolean;
  fileId: string;
  filename: string;
  storageUri: string;
  publicUrl: string;
  fileSize: number;
  checksum: string;
  message: string;
}

export const upload = api(
  { expose: true, method: "POST", path: "/files/upload" },
  async (req: UploadRequest): Promise<UploadResponse> => {
    try {
      log.info("Upload endpoint called", {
        filename: req.filename,
        organizationId: req.organizationId,
        workspaceId: req.workspaceId,
      });

      if (
        !req.filename ||
        !req.fileData ||
        !req.organizationId ||
        !req.workspaceId
      ) {
        throw new Error(
          "filename, fileData, organizationId, and workspaceId are required",
        );
      }

      const org = await prisma.org.findUnique({
        where: { id: req.organizationId },
        select: { id: true, name: true },
      });

      if (!org) {
        throw new Error(`Organization with ID ${req.organizationId} not found`);
      }

      const workspace = await prisma.workspace.findUnique({
        where: { id: req.workspaceId },
        select: { id: true, orgId: true, name: true },
      });

      if (!workspace) {
        throw new Error(`Workspace with ID ${req.workspaceId} not found`);
      }

      if (workspace.orgId !== req.organizationId) {
        throw new Error(
          `Workspace ${req.workspaceId} does not belong to organization ${req.organizationId}`,
        );
      }

      const fileId = randomUUID();
      const fileBuffer = Buffer.from(req.fileData, "base64");
      const fileSize = fileBuffer.length;
      const checksum = createHash("sha256").update(fileBuffer).digest("hex");

      // Extract file extension from original filename
      const fileExtension = req.filename.includes(".")
        ? req.filename.substring(req.filename.lastIndexOf("."))
        : "";

      // TODO: Hack for Prototype
      // const containerName = req.organizationId;
      const containerName = "uploads";
      const blobName = fileId + fileExtension;
      const storageUri = `${containerName}/${blobName}`;

      // Create container if it doesn't exist
      const containerClient =
        blobServiceClient.getContainerClient(containerName);
      await containerClient.createIfNotExists({
        access: "blob", // Make blobs publicly accessible
      });

      // Upload file to Azure Blob Storage
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);
      await blockBlobClient.upload(fileBuffer, fileSize, {
        blobHTTPHeaders: {
          blobContentType: req.mimeType || "application/octet-stream",
        },
      });

      // TODO: Hack for Prototype
      // const publicUrl = blockBlobClient.url;
      const publicUrl = blockBlobClient.url.replace(
        "localhost:10000",
        "host.docker.internal:10000",
      );

      const file = await prisma.file.create({
        data: {
          id: fileId,
          workspaceId: req.workspaceId,
          filename: blobName,
          originalFilename: req.filename,
          category: req.category || FileCategory.DOCUMENT_PROCESSING,
          mimeType: req.mimeType || "application/octet-stream",
          storageUri: storageUri,
          checksum: checksum,
          fileSize: BigInt(fileSize),
          status: FileStatus.UPLOADED,
          metadata: {
            originalName: req.filename,
            uploadTimestamp: new Date().toISOString(),
            containerName: containerName,
          },
        },
      });

      log.info(`File uploaded successfully`, {
        fileId: file.id,
        originalName: req.filename,
        fileSize: fileSize,
      });

      return {
        success: true,
        fileId: file.id,
        filename: file.filename,
        storageUri: file.storageUri,
        publicUrl,
        fileSize,
        checksum,
        message: "File uploaded successfully",
      };
    } catch (err) {
      log.error("Upload error", { error: err, filename: req.filename });
      throw new Error(`Upload failed: ${(err as Error).message}`);
    }
  },
);
