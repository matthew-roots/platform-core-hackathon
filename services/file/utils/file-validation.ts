import { APIError, ErrCode } from "encore.dev/api";
import { Transform } from "stream";

// Supported file extensions (case-insensitive)
export const SUPPORTED_FILE_EXTENSIONS = [
  ".jpeg",
  ".jpg",
  ".tif",
  ".pdf",
  ".png",
  ".csv",
  ".zip",
  ".eml",
  ".msg",
  ".xls",
  ".xlsx",
  ".xlsb",
  ".docx",
  ".heic",
  ".txt",
] as const;

// Magic number signatures for file type detection
export const MAGIC_NUMBERS: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  "application/pdf": [0x25, 0x50, 0x44, 0x46], // %PDF
  "image/tiff": [0x49, 0x49, 0x2a, 0x00], // II*. (little-endian) or MM.* (big-endian)
  "application/zip": [0x50, 0x4b, 0x03, 0x04], // PK.. (also covers DOCX, XLSX)
  "text/plain": [], // TXT files don't have reliable magic numbers
  "text/csv": [], // CSV files don't have reliable magic numbers
  "message/rfc822": [], // EML files start with headers, no fixed magic number
  "application/vnd.ms-outlook": [0xd0, 0xcf, 0x11, 0xe0], // MSG files (Compound Document)
  "application/vnd.ms-excel": [0xd0, 0xcf, 0x11, 0xe0], // XLS files (Compound Document)
  "image/heic": [
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
  ], // ....ftypheic
};

// MIME type mappings for supported file extensions
export const MIME_TYPE_MAP: Record<string, string> = {
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".tif": "image/tiff",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".csv": "text/csv",
  ".zip": "application/zip",
  ".eml": "message/rfc822",
  ".msg": "application/vnd.ms-outlook",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xlsb": "application/vnd.ms-excel.sheet.binary.macroEnabled.12",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".heic": "image/heic",
  ".txt": "text/plain",
};

/**
 * Extracts file extension from filename (case-insensitive)
 */
export function getFileExtension(filename: string): string {
  const lastDotIndex = filename.lastIndexOf(".");
  if (lastDotIndex === -1) {
    return "";
  }
  return filename.substring(lastDotIndex).toLowerCase();
}

/**
 * Validates if file extension is supported
 */
export function validateFileExtension(filename: string): void {
  const extension = getFileExtension(filename);

  if (!extension) {
    throw new APIError(
      ErrCode.InvalidArgument,
      `File "${filename}" has no extension. Supported formats: ${SUPPORTED_FILE_EXTENSIONS.join(", ")}`,
    );
  }

  if (!SUPPORTED_FILE_EXTENSIONS.includes(extension as any)) {
    throw new APIError(
      ErrCode.InvalidArgument,
      `File format "${extension}" is not supported. Supported formats: ${SUPPORTED_FILE_EXTENSIONS.join(", ")}`,
    );
  }
}

/**
 * Gets MIME type based on file extension
 * Falls back to detected MIME type or default if extension not found
 */
export function getMimeTypeFromExtension(
  filename: string,
  detectedMimeType?: string,
): string {
  const extension = getFileExtension(filename);

  // Use our mapping first (most reliable)
  if (MIME_TYPE_MAP[extension]) {
    return MIME_TYPE_MAP[extension];
  }

  // Fall back to detected MIME type from busboy
  if (detectedMimeType && detectedMimeType !== "application/octet-stream") {
    return detectedMimeType;
  }

  // Default fallback
  return "application/octet-stream";
}

/**
 * Detects MIME type based on magic numbers in file content
 */
export function detectMimeTypeByMagicNumber(buffer: Buffer): string | null {
  for (const [mimeType, signature] of Object.entries(MAGIC_NUMBERS)) {
    if (signature.length === 0) continue; // Skip types without reliable magic numbers

    if (buffer.length >= signature.length) {
      const matches = signature.every((byte, index) => buffer[index] === byte);
      if (matches) {
        return mimeType;
      }
    }
  }
  return null;
}

/**
 * Creates a Transform stream that validates magic numbers during streaming
 */
export function createMagicNumberValidator(
  expectedMimeType: string,
  filename: string,
) {
  let headerChecked = false;
  let headerBuffer = Buffer.alloc(0);
  const HEADER_SIZE = 64; // Check first 64 bytes for magic numbers

  return new Transform({
    transform(chunk: Buffer, encoding, callback) {
      try {
        if (!headerChecked) {
          // Accumulate header bytes
          headerBuffer = Buffer.concat([headerBuffer, chunk]);

          // Once we have enough bytes, validate
          if (
            headerBuffer.length >= HEADER_SIZE ||
            headerBuffer.length >= 512
          ) {
            const detectedMimeType = detectMimeTypeByMagicNumber(headerBuffer);

            // Skip validation for file types without reliable magic numbers
            const skipValidation =
              MAGIC_NUMBERS[expectedMimeType]?.length === 0;

            if (
              !skipValidation &&
              detectedMimeType &&
              detectedMimeType !== expectedMimeType
            ) {
              // Handle special cases
              const isOfficeDocument =
                expectedMimeType.includes("openxmlformats") &&
                detectedMimeType === "application/zip";
              const isExcelVariant =
                (expectedMimeType.includes("excel") ||
                  expectedMimeType.includes("spreadsheet")) &&
                (detectedMimeType === "application/vnd.ms-excel" ||
                  detectedMimeType === "application/zip");

              if (!isOfficeDocument && !isExcelVariant) {
                return callback(
                  new Error(
                    `File content mismatch: "${filename}" appears to be ${detectedMimeType} but extension suggests ${expectedMimeType}`,
                  ),
                );
              }
            }

            headerChecked = true;
          }
        }

        // Pass through all chunks
        callback(null, chunk);
      } catch (error) {
        callback(error as Error);
      }
    },
  });
}

/**
 * Validates file format and returns the correct MIME type
 */
export function validateAndGetMimeType(
  filename: string,
  detectedMimeType?: string,
): string {
  // First validate the file extension
  validateFileExtension(filename);

  // Then return the correct MIME type
  return getMimeTypeFromExtension(filename, detectedMimeType);
}
