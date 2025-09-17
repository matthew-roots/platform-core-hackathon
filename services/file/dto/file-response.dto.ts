/**
 * Response DTOs for file operations - EXACT match to original types
 */

export interface FileResponseDto {
    id: string;
    filename: string;
    mimeType: string;
    fileSize: number;
    category: string;
    storageId: string;
    downloadUrl: string;
    createdAt: string;
    createdBy: string;
    metadata?: any;
}

export interface UploadFileResponseDto {
    success: boolean;
    message: string;
    files: UploadFileResultDto[];
}

export interface GetFileResponseDto {
    success: boolean;
    message: string;
    file: FileResponseDto;
}

export interface UploadFileResultDto {
    id?: string;
    filename: string;
    storageId?: string;
    error?: string;
    success: boolean;
}
