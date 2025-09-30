import { useState, useCallback } from "react";
import { apiClient as client } from "../../service-client/client";
import { getAppContext } from "@/utils/app-context";

// Types for the hook
export interface FileUploadItem {
  file: File;
  id: string;
}

export interface FileUploadResult {
  id?: string;
  filename: string;
  storageId?: string;
  error?: string;
  success: boolean;
  originalFileId: string; // Maps back to the FileUploadItem.id
}

export interface FileUploadResponse {
  success: boolean;
  message: string;
  files: FileUploadResult[];
}

export interface FileUploadProgress {
  [fileId: string]: {
    progress: number;
    uploading: boolean;
    completed: boolean;
    error?: string;
  };
}

export interface UseFileUploadReturn {
  uploadFiles: (files: FileUploadItem[]) => Promise<FileUploadResponse>;
  isUploading: boolean;
  progress: FileUploadProgress;
  error: string | null;
  reset: () => void;
}

/**
 * Hook for uploading files using the backend file service
 * Handles up to 10 files per request using FormData
 *
 * @returns Object with upload function and state management
 */
export const useFileUpload = (): UseFileUploadReturn => {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<FileUploadProgress>({});
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setIsUploading(false);
    setProgress({});
    setError(null);
  }, []);

  const uploadFiles = useCallback(
    async (files: FileUploadItem[]): Promise<FileUploadResponse> => {
      // Validate file count
      if (files.length === 0) {
        const errorMsg = "No files provided for upload";
        setError(errorMsg);
        return {
          success: false,
          message: errorMsg,
          files: [],
        };
      }

      if (files.length > 10) {
        const errorMsg = "Maximum 10 files allowed per upload";
        setError(errorMsg);
        return {
          success: false,
          message: errorMsg,
          files: [],
        };
      }

      try {
        setIsUploading(true);
        setError(null);

        // Initialize progress for all files
        const initialProgress: FileUploadProgress = {};
        files.forEach(({ id }) => {
          initialProgress[id] = {
            progress: 0,
            uploading: true,
            completed: false,
          };
        });
        setProgress(initialProgress);

        const organizationId = import.meta.env.VITE_DEFAULT_ORGANIZATION_ID;
        const workspaceId = import.meta.env.VITE_DEFAULT_WORKSPACE_ID;
        const userId = import.meta.env.VITE_DEFAULT_USER_ID;

        // Create FormData
        const formData = new FormData();

        // Add files to form data
        files.forEach(({ file }) => {
          formData.append(`files`, file, file.name);
        });

        // Add metadata
        formData.append("organizationId", organizationId);
        formData.append("workspaceId", workspaceId);
        if (userId) {
          formData.append("createdBy", userId);
        }

        // Update progress to show upload starting
        setProgress((prev) => {
          const updated = { ...prev };
          files.forEach(({ id }) => {
            updated[id] = {
              ...updated[id],
              progress: 10,
            };
          });
          return updated;
        });

        // Make the upload request
        const response = await client.file.uploadFiles({
          method: "POST",
          body: formData,
          // Note: Don't set Content-Type header - let the browser set it with boundary
        });

        // Update progress while processing response
        setProgress((prev) => {
          const updated = { ...prev };
          files.forEach(({ id }) => {
            updated[id] = {
              ...updated[id],
              progress: 80,
            };
          });
          return updated;
        });

        if (!response.ok) {
          throw new Error(`Upload failed with status: ${response.status}`);
        }

        const result: FileUploadResponse = await response.json();

        // Map results back to original file IDs and update progress
        const mappedResults: FileUploadResult[] = result.files.map(
          (fileResult, index) => ({
            ...fileResult,
            originalFileId: files[index]?.id || `unknown-${index}`,
          }),
        );

        // Update final progress
        const finalProgress: FileUploadProgress = {};
        mappedResults.forEach((fileResult) => {
          finalProgress[fileResult.originalFileId] = {
            progress: 100,
            uploading: false,
            completed: true,
            error: fileResult.error,
          };
        });
        setProgress(finalProgress);

        setIsUploading(false);

        return {
          ...result,
          files: mappedResults,
        };
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? err.message
            : "Upload failed with unknown error";
        setError(errorMessage);
        setIsUploading(false);

        // Update progress to show all files failed
        setProgress((prev) => {
          const updated = { ...prev };
          files.forEach(({ id }) => {
            updated[id] = {
              progress: 0,
              uploading: false,
              completed: false,
              error: errorMessage,
            };
          });
          return updated;
        });

        return {
          success: false,
          message: errorMessage,
          files: files.map(({ file, id }) => ({
            filename: file.name,
            success: false,
            error: errorMessage,
            originalFileId: id,
          })),
        };
      }
    },
    [],
  );

  return {
    uploadFiles,
    isUploading,
    progress,
    error,
    reset,
  };
};
