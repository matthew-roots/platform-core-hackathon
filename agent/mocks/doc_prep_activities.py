"""
Document Preparation Mock Activities
===================================

Mock activities for document processing workflows to avoid external dependencies
during testing. These mocks simulate OCR, file splitting, and LLM extraction.
"""

from typing import List, Dict, Any


class MockDocPrepActivities:
    """Mock activities for document processing to avoid external dependencies."""

    @staticmethod
    async def mock_split_file(blob_url: str) -> List[Dict[str, str]]:
        """
        Mock file unpacking/splitting functionality.

        Args:
            blob_url: URL of the blob to split

        Returns:
            List of mock file objects with publicUrl, filename, and mimeType
        """
        return [
            {
                "publicUrl": "http://mock-storage/file1.pdf",
                "filename": "file1.pdf",
                "mimeType": "application/pdf",
            }
        ]

    @staticmethod
    async def mock_split_multiple_files(blob_url: str) -> List[Dict[str, str]]:
        """
        Mock file unpacking that returns multiple files for testing multi-file workflows.

        Args:
            blob_url: URL of the blob to split

        Returns:
            List of mock file objects representing multiple extracted files
        """
        return [
            {
                "publicUrl": "http://mock-storage/file1.pdf",
                "filename": "police_report.pdf",
                "mimeType": "application/pdf",
            },
            {
                "publicUrl": "http://mock-storage/file2.pdf",
                "filename": "medical_invoice.pdf",
                "mimeType": "application/pdf",
            },
        ]

    @staticmethod
    async def mock_run_ocr(page_blob_url: str) -> str:
        """
        Mock OCR processing functionality.

        Args:
            page_blob_url: URL of the page/document to OCR

        Returns:
            Mock URL to OCR results JSON
        """
        return "http://mock-storage/ocr-results.json"

    @staticmethod
    async def mock_download_ocr_json(json_blob_urls) -> str:
        """
        Mock OCR JSON download and text extraction.

        Args:
            json_blob_urls: URLs of OCR result JSON files

        Returns:
            Mock extracted text for LLM processing
        """
        return "Sample document text extracted from OCR for LLM processing. This includes invoice details, amounts, dates, and vendor information."

    @staticmethod
    async def mock_extract_with_llm(extraction_input: Dict[str, Any]) -> Dict[str, Any]:
        """
        Mock LLM extraction functionality.

        Args:
            extraction_input: Input parameters for LLM extraction

        Returns:
            Mock extracted fields in the expected format
        """
        return {
            "extracted_fields": {
                "date": "2024-01-15",
                "amount": "1250.00",
                "vendor": "Sample Vendor Inc",
                "invoice_number": "INV-2024-001",
                "category": "services",
            },
            "confidence_scores": {"date": 0.95, "amount": 0.98, "vendor": 0.87},
        }

    @staticmethod
    async def mock_classification_extraction(
        extraction_input: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Mock LLM extraction for document classification scenarios.

        Args:
            extraction_input: Input parameters for classification

        Returns:
            Mock classification results
        """
        # Simulate classification as police report for conditional logic testing
        return {
            "extracted_fields": {
                "category": "police_report",
                "document_type": "incident_report",
                "confidence": "high",
            }
        }


class MockLLMExtractionActivities:
    """Mock activities specifically for LLM extraction workflows."""

    @staticmethod
    async def mock_invoice_extraction(
        extraction_input: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Mock invoice-specific extraction."""
        return {
            "extracted_fields": {
                "invoice_number": "INV-2024-12345",
                "date": "2024-09-22",
                "due_date": "2024-10-22",
                "vendor": "Acme Services LLC",
                "total_amount": "2,847.50",
                "tax_amount": "247.50",
                "line_items": [
                    {"description": "Professional Services", "amount": "2,000.00"},
                    {"description": "Materials", "amount": "600.00"},
                ],
            }
        }

    @staticmethod
    async def mock_receipt_extraction(
        extraction_input: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Mock receipt-specific extraction."""
        return {
            "extracted_fields": {
                "merchant": "Office Supply Store",
                "date": "2024-09-20",
                "total": "89.47",
                "payment_method": "Credit Card",
                "items": [
                    {"name": "Paper Reams", "qty": 2, "price": "24.99"},
                    {"name": "Ink Cartridges", "qty": 1, "price": "39.49"},
                ],
            }
        }


class MockHTTPActivities:
    """Mock HTTP activities for testing external API calls."""

    @staticmethod
    async def mock_postman_echo_response() -> Dict[str, Any]:
        """Mock response from Postman Echo API."""
        return {
            "data": {"test_field": "test_value", "timestamp": "2024-09-22T10:30:00Z"},
            "headers": {"content-type": "application/json"},
            "json": {"test_field": "test_value", "timestamp": "2024-09-22T10:30:00Z"},
            "url": "https://postman-echo.com/post",
        }
