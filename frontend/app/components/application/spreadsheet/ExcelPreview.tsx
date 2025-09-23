import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { Table } from "../table/table";

export interface ExcelPreviewProps {
  file?: File;
  blobUrl?: string;
  maxRows?: number;
  maxCols?: number;
  /** Whether to treat the first row as headers (default: true) */
  hasHeaders?: boolean;
}

/**
 * ExcelPreview renders a preview of the first few rows and columns of an Excel file.
 * @param file The Excel file to preview (optional if blobUrl is provided)
 * @param blobUrl URL to the Excel file (optional if file is provided)
 * @param maxRows Maximum number of rows to display (default: 50)
 * @param maxCols Maximum number of columns to display (default: 50)
 * @param hasHeaders Whether to treat the first row as headers (default: true)
 */
const ExcelPreview: React.FC<ExcelPreviewProps> = ({
  file,
  blobUrl,
  maxRows = 50,
  maxCols = 50,
  hasHeaders = true,
}) => {
  const [data, setData] = useState<any[][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;

    const loadExcelFromFile = (fileObj: File) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const workbook = XLSX.read(e.target?.result, { type: "array" });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const rows: any[][] = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            raw: false,
            dateNF: "mm/dd/yyyy",
          });
          if (isMounted) {
            setData(rows.slice(0, maxRows).map((row) => row.slice(0, maxCols)));
            setIsLoading(false);
          }
        } catch (err) {
          console.error("Excel parsing error:", err);
          if (isMounted) {
            setError("Failed to parse Excel file.");
            setIsLoading(false);
          }
        }
      };
      reader.onerror = () => {
        if (isMounted) {
          setError("Failed to read file.");
          setIsLoading(false);
        }
      };
      reader.readAsArrayBuffer(fileObj);
    };

    const loadExcelFromUrl = async (url: string) => {
      try {
        console.log("[ExcelPreview] Loading Excel from URL:", url);
        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(
            `Failed to fetch Excel file: ${response.status} ${response.statusText}`,
          );
        }

        const arrayBuffer = await response.arrayBuffer();

        try {
          const workbook = XLSX.read(arrayBuffer, { type: "array" });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const rows: any[][] = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            raw: false,
            dateNF: "mm/dd/yyyy",
          });

          if (isMounted) {
            console.log(
              "[ExcelPreview] Successfully loaded Excel data, rows:",
              rows.length,
            );
            setData(rows.slice(0, maxRows).map((row) => row.slice(0, maxCols)));
            setIsLoading(false);
          }
        } catch (parseErr) {
          console.error("[ExcelPreview] Excel parsing error:", parseErr);
          if (isMounted) {
            setError("Failed to parse Excel file from URL.");
            setIsLoading(false);
          }
        }
      } catch (fetchErr: unknown) {
        console.error("[ExcelPreview] Excel fetch error:", fetchErr);
        if (isMounted) {
          // Type guard to handle the error safely
          const errorMessage =
            fetchErr instanceof Error
              ? fetchErr.message
              : "Unknown error fetching Excel file";

          setError(`Failed to fetch Excel file: ${errorMessage}`);
          setIsLoading(false);
        }
      }
    };

    // Reset states on new props
    setData([]);
    setError(null);
    setIsLoading(true);

    if (file) {
      loadExcelFromFile(file);
    } else if (blobUrl) {
      loadExcelFromUrl(blobUrl);
    } else {
      setError("No Excel file or URL provided.");
      setIsLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [file, blobUrl, maxRows, maxCols]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center p-4">
          <div className="text-red-500 mb-2">{error}</div>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Try downloading the file and opening it in Excel instead.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div
            className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600 dark:border-primary-400 mx-auto mb-4"
            role="status"
          ></div>
          <div className="text-gray-600 dark:text-gray-300">
            Loading Excel preview...
          </div>
        </div>
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center p-4">
          <p className="text-gray-600 dark:text-gray-400">
            This Excel file appears to be empty.
          </p>
        </div>
      </div>
    );
  }

  const shouldShowHeaders = hasHeaders && data.length > 0;
  const headers = shouldShowHeaders ? data[0] : [];
  const bodyRows = shouldShowHeaders ? data.slice(1) : data;

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 w-full overflow-auto">
        <div className="min-w-full">
          <Table size="sm" aria-label="Excel file preview">
            {shouldShowHeaders && (
              <Table.Header>
                {headers.map((header, colIndex) => (
                  <Table.Head
                    key={colIndex}
                    label={String(header ?? `Column ${colIndex + 1}`)}
                  >
                    {/* Header content is handled by the label prop */}
                  </Table.Head>
                ))}
              </Table.Header>
            )}
            <Table.Body>
              {bodyRows.map((row, rowIndex) => (
                <Table.Row key={rowIndex} id={`row-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <Table.Cell key={cellIndex}>
                      <span className="text-xs whitespace-nowrap">
                        {String(cell ?? "")}
                      </span>
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      </div>
    </div>
  );
};

export default ExcelPreview;
