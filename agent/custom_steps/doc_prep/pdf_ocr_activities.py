"""
PDF and OCR Processing Activities for Temporal workflows.

This module contains activities for:
- PDF splitting into individual pages
- OCR processing via AWS Textract

Dependencies:
- Azure Blob Storage for file storage
- AWS Textract for OCR processing
"""

# Standard library imports
import json
import os
from io import BytesIO

# Third-party imports
import boto3
from azure.core.credentials import AzureNamedKeyCredential
from azure.storage.blob import BlobClient, BlobServiceClient
from pypdf import PdfReader, PdfWriter
from temporalio import activity

# =============================================================================
# CONFIGURATION CONSTANTS
# =============================================================================

ORGANIZATION_ID = os.environ["ORGANIZATION_ID"]
WORKSPACE_ID = os.environ["WORKSPACE_ID"]
ENCORE_API_URL = os.environ["ENCORE_API_URL"]
CREATED_BY = os.environ["CREATED_BY"]


# =============================================================================
# AZURE STORAGE HELPERS
# =============================================================================


def _get_azure_credentials() -> tuple[str, AzureNamedKeyCredential]:
    """Get Azure storage credentials from environment variables."""
    account_name = os.environ["AZURE_STORAGE_ACCOUNT_URL"].split("/")[-1]
    account_key = os.environ["AZURE_STORAGE_ACCOUNT_KEY"]
    return account_name, AzureNamedKeyCredential(account_name, account_key)


def _create_blob_service_client() -> BlobServiceClient:
    """Create Azure Blob Service Client with credentials."""
    account_name, credential = _get_azure_credentials()
    return BlobServiceClient(
        account_url=os.environ["AZURE_STORAGE_ACCOUNT_URL"], credential=credential
    )


def _ensure_container_exists(
    blob_service_client: BlobServiceClient, container_name: str
) -> None:
    """Ensure the specified container exists, create if it doesn't."""
    container_client = blob_service_client.get_container_client(container_name)
    if not container_client.exists():
        container_client.create_container()


# =============================================================================
# PDF PROCESSING FUNCTIONS
# =============================================================================

@activity.defn
async def split_pdf(pdf_blob_url: str) -> list[str]:
    """
    Split a PDF file into individual pages and upload each page to blob storage.

    Args:
        pdf_blob_url: URL to the PDF file in Azure blob storage

    Returns:
        list[str]: List of URLs to the individual page PDFs
    """
    activity.logger.info(f"Splitting PDF from Blob URL: {pdf_blob_url}")

    # Download PDF
    _, credential = _get_azure_credentials()
    blob_client = BlobClient.from_blob_url(pdf_blob_url, credential=credential)

    if not blob_client.blob_name.lower().endswith(".pdf"):
        raise ValueError("File must be a PDF")

    pdf_data = blob_client.download_blob().readall()
    reader = PdfReader(BytesIO(pdf_data))

    # Setup blob service for uploads
    blob_service_client = _create_blob_service_client()
    _ensure_container_exists(blob_service_client, "images")

    page_urls = []
    for page_num, page in enumerate(reader.pages):
        writer = PdfWriter()
        writer.add_page(page)

        # Create page buffer
        page_buffer = BytesIO()
        writer.write(page_buffer)
        page_buffer.seek(0)

        # Upload page
        page_blob_name = f"page_{page_num}_{os.urandom(8).hex()}.pdf"
        page_blob_client = blob_service_client.get_blob_client(
            container="images", blob=page_blob_name
        )
        page_blob_client.upload_blob(page_buffer.getvalue(), overwrite=True)
        page_urls.append(page_blob_client.url)

    return page_urls


@activity.defn
async def run_ocr(page_blob_url: str) -> str:
    """
    Run OCR on a page using AWS Textract and store results in blob storage.

    Args:
        page_blob_url: URL to the page image/PDF in Azure blob storage

    Returns:
        URL to the OCR results JSON file in blob storage
    """
    activity.logger.info(f"Running OCR from Blob URL: {page_blob_url}")

    # Download page data
    _, credential = _get_azure_credentials()
    blob_client = BlobClient.from_blob_url(page_blob_url, credential=credential)
    page_data = blob_client.download_blob().readall()

    # Run OCR with Textract
    textract_client = boto3.client(
        "textract",
        aws_access_key_id=os.environ["TEXTRACT_ACCESS_KEY"],
        aws_secret_access_key=os.environ["TEXTRACT_SECRET_KEY"],
        region_name=os.environ["TEXTRACT_REGION"],
    )

    response = textract_client.detect_document_text(Document={"Bytes": page_data})

    # Extract structured data from Textract response
    words = []
    lines = []

    for block in response.get("Blocks", []):
        block_data = {
            "text": block.get("Text", ""),
            "confidence": block.get("Confidence", 0),
            "geometry": block.get("Geometry", {}),
        }

        if block["BlockType"] == "WORD":
            words.append(block_data)
        elif block["BlockType"] == "LINE":
            lines.append(block_data)

    ocr_result = {"words": words, "lines": lines, "page_count": 1}

    # Save OCR result to blob storage
    blob_service_client = _create_blob_service_client()
    _ensure_container_exists(blob_service_client, "ocr")

    result_blob_name = blob_client.blob_name.replace(".pdf", ".json")
    result_blob_client = blob_service_client.get_blob_client(
        container="ocr", blob=result_blob_name
    )

    json_data = json.dumps(ocr_result)
    result_blob_client.upload_blob(json_data, overwrite=True)

    return result_blob_client.url
