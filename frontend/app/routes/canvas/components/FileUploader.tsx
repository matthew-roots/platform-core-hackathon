import { useState } from "react";
import { FileUpload } from "@/components/application/file-upload/file-upload-base";
// import { UploadRequest } from "../types";

const uploadFile = (file: File, onProgress: (progress: number) => void) => {
  // Add your upload logic here...

  // This is dummy upload logic
  let progress = 0;
  const interval = setInterval(() => {
    onProgress(++progress);
    if (progress === 100) {
      clearInterval(interval);
    }
  }, 100);
};

export const FileUploader = (props: { isDisabled?: boolean }) => {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);

  console.log({ uploadedFiles });

  const handleDropFiles = (files: FileList) => {
    const newFiles = Array.from(files);
    const newFilesWithIds = newFiles.map((file) => ({
      id: Math.random().toString(),
      name: file.name,
      size: file.size,
      type: file.type,
      progress: 0,
      fileObject: file,
    }));

    setUploadedFiles([
      ...newFilesWithIds.map(({ fileObject: _, ...file }) => file),
      ...uploadedFiles,
    ]);

    newFilesWithIds.forEach(({ id, fileObject }) => {
      uploadFile(fileObject, (progress) => {
        setUploadedFiles((prev) =>
          prev.map((uploadedFile) =>
            uploadedFile.id === id
              ? { ...uploadedFile, progress }
              : uploadedFile,
          ),
        );
      });
    });
  };

  const handleDeleteFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((file) => file.id !== id));
  };

  const handleRetryFile = (id: string) => {
    const file = uploadedFiles.find((file) => file.id === id);
    if (!file) return;

    uploadFile(new File([], file.name, { type: file.type }), (progress) => {
      setUploadedFiles((prev) =>
        prev.map((uploadedFile) =>
          uploadedFile.id === id
            ? { ...uploadedFile, progress, failed: false }
            : uploadedFile,
        ),
      );
    });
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
