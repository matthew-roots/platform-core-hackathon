import { useState, useEffect } from "react";
import { FileUpload } from "@/components/application/file-upload/file-upload-base";
import { useFileUpload, type FileUploadItem } from "@/hooks/use-file-upload";

// Define the UploadedFile interface for the component state
interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  progress: number;
  failed?: boolean;
  uploadResult?: {
    id?: string;
    filename: string;
    storageId?: string;
    success: boolean;
  };
  errorMessage?: string;
  originalFile?: File;
}

export const FileUploader = (props: { 
  isDisabled?: boolean;
  onFilesUploaded?: (files: UploadedFile[]) => void;
}) => {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const { uploadFiles, isUploading, progress, error, reset } = useFileUpload();

  const handleDropFiles = async (files: FileList) => {
    const newFiles = Array.from(files);
    const newFilesWithIds = newFiles.map((file) => ({
      id: Math.random().toString(),
      name: file.name,
      size: file.size,
      type: file.type,
      progress: 0,
      originalFile: file,
    }));

    setUploadedFiles([...newFilesWithIds, ...uploadedFiles]);

    // Prepare files for the hook
    const filesToUpload: FileUploadItem[] = newFilesWithIds.map(
      ({ id, originalFile }) => ({
        id,
        file: originalFile!,
      }),
    );

    try {
      // Use the hook to upload files
      const result = await uploadFiles(filesToUpload);

      // Update uploaded files with results
      setUploadedFiles((prev) => {
        const updatedFiles = prev.map((uploadedFile) => {
          const fileResult = result.files.find(
            (r) => r.originalFileId === uploadedFile.id,
          );

          if (fileResult) {
            return {
              ...uploadedFile,
              progress: fileResult.success ? 100 : 0,
              failed: !fileResult.success,
              uploadResult: fileResult,
              errorMessage: fileResult.error,
            };
          }

          return uploadedFile;
        });

        // Call the callback with successfully uploaded files
        if (result.success && props.onFilesUploaded) {
          const successfulFiles = updatedFiles.filter(file => 
            file.uploadResult && file.uploadResult.success
          );
          props.onFilesUploaded(successfulFiles);
        }

        return updatedFiles;
      });

      if (result.success) {
        console.log("Upload successful:", result);
      } else {
        console.error("Upload failed:", result.message);
      }
    } catch (error) {
      console.error("Upload failed:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";

      // Mark all new files as failed
      setUploadedFiles((prev) =>
        prev.map((uploadedFile) => {
          if (
            newFilesWithIds.some((newFile) => newFile.id === uploadedFile.id)
          ) {
            return {
              ...uploadedFile,
              failed: true,
              progress: 0,
              errorMessage,
            };
          }
          return uploadedFile;
        }),
      );
    }
  };

  // Sync hook progress with component state
  useEffect(() => {
    setUploadedFiles((prev) =>
      prev.map((uploadedFile) => {
        const fileProgress = progress[uploadedFile.id];
        if (fileProgress) {
          return {
            ...uploadedFile,
            progress: fileProgress.progress,
            failed: !!fileProgress.error,
            errorMessage: fileProgress.error,
          };
        }
        return uploadedFile;
      }),
    );
  }, [progress]);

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
      // Prepare file for retry
      const fileToUpload: FileUploadItem = {
        id: file.id,
        file: file.originalFile,
      };

      // Use the hook to retry upload
      const result = await uploadFiles([fileToUpload]);
      const fileResult = result.files[0];

      if (fileResult) {
        setUploadedFiles((prev) =>
          prev.map((uploadedFile) =>
            uploadedFile.id === id
              ? {
                  ...uploadedFile,
                  progress: fileResult.success ? 100 : 0,
                  failed: !fileResult.success,
                  uploadResult: fileResult,
                  errorMessage: fileResult.error,
                }
              : uploadedFile,
          ),
        );

        if (fileResult.success) {
          console.log("Retry upload successful:", fileResult);
        }
      }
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
