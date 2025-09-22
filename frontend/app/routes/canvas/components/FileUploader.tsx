//TODO: Refactor this to use the updated file upload service. Understand how this will interact with the trigger service.

import { useState } from "react";
import { FileUpload } from "@/components/application/file-upload/file-upload-base";
import { getAppContext, getApiBaseUrl } from "@/utils/app-context";

// Define the UploadedFile interface
interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  progress: number;
  failed?: boolean;
  uploadResult?: UploadResponse; // Store the successful upload result
  errorMessage?: string; // Store error message for failed uploads
  originalFile?: File; // Store original file for retry functionality
}

// Define the upload request/response types based on the service
interface UploadRequest {
  filename: string;
  fileData: string;
  mimeType?: string;
  organizationId: string;
  workspaceId: string;
  category?: string;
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

// Helper function to convert file to base64
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // Remove the data:mime;base64, prefix
      const base64 = result.split(",")[1];
      resolve(base64);
    };
    reader.onerror = (error) => reject(error);
  });
};

const uploadFile = async (
  file: File,
  onProgress: (progress: number) => void,
): Promise<UploadResponse> => {
  try {
    // Convert file to base64
    const fileData = await fileToBase64(file);

    // Get app context for organization and workspace IDs
    const { organizationId, workspaceId } = getAppContext();

    const uploadRequest: UploadRequest = {
      filename: file.name,
      fileData,
      mimeType: file.type,
      organizationId,
      workspaceId,
      category: "DOCUMENT_PROCESSING",
    };

    // Make the request to the upload service
    const apiUrl = `${getApiBaseUrl()}/files/upload`;
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(uploadRequest),
    });

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.statusText}`);
    }

    const result: UploadResponse = await response.json();

    // Simulate progress for user feedback
    onProgress(100);

    return result;
  } catch (error) {
    console.error("Upload error:", error);
    throw error;
  }
};

export const FileUploader = (props: { isDisabled?: boolean }) => {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);

  const handleDropFiles = (files: FileList) => {
    const newFiles = Array.from(files);
    const newFilesWithIds = newFiles.map((file) => ({
      id: Math.random().toString(),
      name: file.name,
      size: file.size,
      type: file.type,
      progress: 0,
      originalFile: file, // Store the original file
    }));

    setUploadedFiles([...newFilesWithIds, ...uploadedFiles]);

    // Handle each file upload
    newFilesWithIds.forEach(async ({ id, originalFile }) => {
      try {
        // Start upload with progress simulation
        let currentProgress = 0;
        const progressInterval = setInterval(() => {
          currentProgress += 10;
          if (currentProgress < 90) {
            setUploadedFiles((prev) =>
              prev.map((uploadedFile) =>
                uploadedFile.id === id
                  ? { ...uploadedFile, progress: currentProgress }
                  : uploadedFile,
              ),
            );
          }
        }, 200);

        // Perform actual upload
        const result = await uploadFile(originalFile, (progress) => {
          clearInterval(progressInterval);
          setUploadedFiles((prev) =>
            prev.map((uploadedFile) =>
              uploadedFile.id === id
                ? { ...uploadedFile, progress }
                : uploadedFile,
            ),
          );
        });

        // Store the successful upload result
        setUploadedFiles((prev) =>
          prev.map((uploadedFile) =>
            uploadedFile.id === id
              ? { ...uploadedFile, uploadResult: result }
              : uploadedFile,
          ),
        );

        console.log("Upload successful:", result);
      } catch (error) {
        console.error("Upload failed:", error);
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error occurred";
        setUploadedFiles((prev) =>
          prev.map((uploadedFile) =>
            uploadedFile.id === id
              ? {
                  ...uploadedFile,
                  failed: true,
                  progress: 0,
                  errorMessage,
                }
              : uploadedFile,
          ),
        );
      }
    });
  };

  const handleDeleteFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((file) => file.id !== id));
  };

  const handleRetryFile = async (id: string) => {
    const file = uploadedFiles.find((file) => file.id === id);
    if (!file || !file.originalFile) {
      console.error("Cannot retry: original file not found");
      return;
    }

    // Reset file state
    setUploadedFiles((prev) =>
      prev.map((uploadedFile) =>
        uploadedFile.id === id
          ? {
              ...uploadedFile,
              progress: 0,
              failed: false,
              errorMessage: undefined,
            }
          : uploadedFile,
      ),
    );

    try {
      // Start upload with progress simulation
      let currentProgress = 0;
      const progressInterval = setInterval(() => {
        currentProgress += 10;
        if (currentProgress < 90) {
          setUploadedFiles((prev) =>
            prev.map((uploadedFile) =>
              uploadedFile.id === id
                ? { ...uploadedFile, progress: currentProgress }
                : uploadedFile,
            ),
          );
        }
      }, 200);

      // Perform actual upload with the original file
      const result = await uploadFile(file.originalFile, (progress) => {
        clearInterval(progressInterval);
        setUploadedFiles((prev) =>
          prev.map((uploadedFile) =>
            uploadedFile.id === id
              ? { ...uploadedFile, progress }
              : uploadedFile,
          ),
        );
      });

      // Store the successful upload result
      setUploadedFiles((prev) =>
        prev.map((uploadedFile) =>
          uploadedFile.id === id
            ? { ...uploadedFile, uploadResult: result }
            : uploadedFile,
        ),
      );

      console.log("Retry upload successful:", result);
    } catch (error) {
      console.error("Retry failed:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      setUploadedFiles((prev) =>
        prev.map((uploadedFile) =>
          uploadedFile.id === id
            ? {
                ...uploadedFile,
                failed: true,
                progress: 0,
                errorMessage,
              }
            : uploadedFile,
        ),
      );
    }
  };

  return (
    <FileUpload.Root>
      <FileUpload.DropZone
        isDisabled={props.isDisabled}
        onDropFiles={handleDropFiles}
      />

      <FileUpload.List>
        {uploadedFiles.map((file) => (
          <FileUpload.ListItemProgressBar
            key={file.id}
            {...file}
            size={file.size}
            onDelete={() => handleDeleteFile(file.id)}
            onRetry={() => handleRetryFile(file.id)}
          />
        ))}
      </FileUpload.List>
    </FileUpload.Root>
  );
};
