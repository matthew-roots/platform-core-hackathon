"""
Document Processing and OCR Activities for Temporal workflows.

This module contains activities for:
- Multi-format document processing (PDF, DOC, DOCX, DOCM, TXT, images) with page splitting
- OCR processing via AWS Textract

Supported formats: PDF, DOC, DOCX, DOCM, TXT, JPEG, JPG, PNG, TIF, HEIC
All document pages are converted to high-quality PNG format for consistent processing.

Document conversion strategy:
- PDF: Direct processing with pypdfium2
- DOC/DOCX/DOCM: External API conversion to PDF, then pypdfium2 processing
- Images: Direct conversion to PNG with Pillow
- TXT: Rendered to PNG with pagination

Dependencies:
- Azure Blob Storage for file storage
- AWS Textract for OCR processing
- pypdfium2 for PDF processing
- External document conversion API for Office documents
- Pillow for image processing
"""

# Standard library imports
import json
import os
from io import BytesIO

# Third-party imports
import aiohttp
import boto3
from azure.core.credentials import AzureNamedKeyCredential
from azure.storage.blob import BlobClient, BlobServiceClient
from PIL import Image, ImageDraw, ImageFont
import pypdfium2 as pdfium
from temporalio import activity

# Local imports
from .constants import (
    API_TIMEOUT_SECONDS,
    DOC_CONVERTER_API_URL,
)

# =============================================================================
# DERIVED CONSTANTS
# =============================================================================

# Extensions that require external API conversion to PDF (subset of supported extensions)
DOC_CONVERSION_EXTENSIONS = [".doc", ".docx", ".docm"]

# OCR-specific supported extensions (subset of all supported extensions)
OCR_SUPPORTED_EXTENSIONS = [
    ".jpeg",
    ".jpg",
    ".tif",
    ".pdf",
    ".png",
    ".docx",
    ".doc",
    ".docm",
    ".heic",
    ".txt",
]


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
# DOCUMENT PROCESSING FUNCTIONS
# =============================================================================


def _detect_file_type(blob_name: str) -> str:
    """Detect file type from extension."""
    extension = os.path.splitext(blob_name.lower())[1]
    if extension not in OCR_SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type: {extension}. Supported types: {OCR_SUPPORTED_EXTENSIONS}"
        )
    return extension


def _process_pdf(file_data: bytes) -> list[bytes]:
    """Extract pages from PDF and convert to PNG bytes."""
    pdf = pdfium.PdfDocument(file_data)
    png_pages = []

    for page_num in range(len(pdf)):
        page = pdf.get_page(page_num)
        # Render at high resolution for quality (300 DPI)
        bitmap = page.render(scale=300 / 72)  # 72 DPI is default, scale to 300 DPI
        pil_image = bitmap.to_pil()

        # Convert to PNG bytes
        png_buffer = BytesIO()
        pil_image.save(png_buffer, format="PNG", optimize=True)
        png_pages.append(png_buffer.getvalue())

        page.close()

    pdf.close()
    return png_pages


async def _convert_document_to_pdf(file_data: bytes, file_extension: str) -> bytes:
    """Convert document to PDF using external API."""
    activity.logger.info(f"Converting {file_extension} to PDF using external API")

    timeout = aiohttp.ClientTimeout(total=API_TIMEOUT_SECONDS)

    # Prepare form data
    form_data = aiohttp.FormData()
    form_data.add_field(
        "file",
        file_data,
        filename=f"document{file_extension}",
        content_type="application/octet-stream",
    )

    try:
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.post(
                DOC_CONVERTER_API_URL,
                params={"target_extension": "pdf"},
                data=form_data,
            ) as response:
                if response.status == 200:
                    pdf_data = await response.read()
                    activity.logger.info(
                        f"Successfully converted {file_extension} to PDF"
                    )
                    return pdf_data
                else:
                    error_text = await response.text()
                    raise ValueError(
                        f"Document conversion API failed with status {response.status}: {error_text}"
                    )
    except aiohttp.ClientError as e:
        raise ValueError(f"Failed to connect to document conversion API: {e}")
    except Exception as e:
        raise ValueError(f"Document conversion failed: {e}")


def _process_image(file_data: bytes, file_extension: str) -> list[bytes]:
    """Convert single image to PNG format."""
    try:
        image = Image.open(BytesIO(file_data))
        # Convert to RGB if necessary (handles CMYK, P mode, etc.)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGB")

        # Convert to PNG bytes
        png_buffer = BytesIO()
        image.save(png_buffer, format="PNG", optimize=True)
        return [png_buffer.getvalue()]
    except Exception as e:
        raise ValueError(f"Failed to process image: {e}")


def _process_text(file_data: bytes) -> list[bytes]:
    """Render text file as PNG image(s) with pagination and proper text wrapping."""
    try:
        text_content = file_data.decode("utf-8")
    except UnicodeDecodeError:
        # Try other encodings
        for encoding in ["latin1", "cp1252"]:
            try:
                text_content = file_data.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        else:
            raise ValueError("Could not decode text file")

    # Split into lines and apply text wrapping
    original_lines = text_content.split("\n")
    wrapped_lines = []

    # Maximum characters per line to avoid PIL's string length limit
    max_chars_per_line = 100

    for line in original_lines:
        if len(line) <= max_chars_per_line:
            wrapped_lines.append(line)
        else:
            # Split long lines into chunks
            for i in range(0, len(line), max_chars_per_line):
                chunk = line[i : i + max_chars_per_line]
                wrapped_lines.append(chunk)

    # Basic pagination: 45 lines per page (reduced to account for wrapped lines)
    lines_per_page = 45
    pages = []

    for i in range(0, len(wrapped_lines), lines_per_page):
        page_lines = wrapped_lines[i : i + lines_per_page]

        # Create image with text
        img_width, img_height = 800, 1100  # A4-like ratio
        image = Image.new("RGB", (img_width, img_height), "white")
        draw = ImageDraw.Draw(image)

        # Use default font
        try:
            font = ImageFont.load_default()
        except Exception:
            font = None

        # Draw text with proper bounds checking
        y_position = 50
        line_height = 22  # Slightly increased for better readability

        for line in page_lines:
            if y_position > img_height - 100:  # Leave margin at bottom
                break

            # Ensure line is not empty and not too long for PIL
            if line and len(line) <= max_chars_per_line:
                try:
                    draw.text((50, y_position), line, fill="black", font=font)
                except ValueError as e:
                    # If still too long, truncate further
                    if "too many characters" in str(e):
                        truncated_line = line[:50] + "..." if len(line) > 50 else line
                        draw.text(
                            (50, y_position), truncated_line, fill="black", font=font
                        )
                    else:
                        raise

            y_position += line_height

        # Convert to PNG bytes
        png_buffer = BytesIO()
        image.save(png_buffer, format="PNG", optimize=True)
        pages.append(png_buffer.getvalue())

    return pages if pages else [b""]  # Return empty page if no content


@activity.defn
async def split_pages(file_blob_url: str) -> list[str]:
    """
    Split a document file into individual pages and upload each page as PNG to blob storage.
    Supports PDF, DOC, DOCX, DOCM, TXT, and various image formats.

    Args:
        file_blob_url: URL to the document file in Azure blob storage

    Returns:
        list[str]: List of URLs to the individual page PNG files
    """
    activity.logger.info(f"Splitting document from Blob URL: {file_blob_url}")

    # Download file
    _, credential = _get_azure_credentials()
    blob_client = BlobClient.from_blob_url(file_blob_url, credential=credential)

    # Detect file type
    file_extension = _detect_file_type(blob_client.blob_name)
    file_data = blob_client.download_blob().readall()

    # Process based on file type
    try:
        if file_extension == ".pdf":
            png_pages = _process_pdf(file_data)
        elif file_extension in DOC_CONVERSION_EXTENSIONS:
            # Convert document to PDF using external API, then process as PDF
            pdf_data = await _convert_document_to_pdf(file_data, file_extension)
            png_pages = _process_pdf(pdf_data)
        elif file_extension == ".txt":
            png_pages = _process_text(file_data)
        elif file_extension in [".jpeg", ".jpg", ".png", ".tif", ".heic"]:
            png_pages = _process_image(file_data, file_extension)
        else:
            raise ValueError(f"Processing not implemented for {file_extension}")
    except Exception as e:
        activity.logger.error(f"Error processing {file_extension} file: {e}")
        raise

    # Setup blob service for uploads
    blob_service_client = _create_blob_service_client()
    _ensure_container_exists(blob_service_client, "images")

    # Upload pages as PNG files
    page_urls = []
    for page_num, png_data in enumerate(png_pages):
        page_blob_name = f"page_{page_num}_{os.urandom(8).hex()}.png"
        page_blob_client = blob_service_client.get_blob_client(
            container="images", blob=page_blob_name
        )
        page_blob_client.upload_blob(png_data, overwrite=True)
        page_urls.append(page_blob_client.url)

    activity.logger.info(f"Successfully split document into {len(page_urls)} pages")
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

    result_blob_name = blob_client.blob_name.replace(".png", ".json").replace(
        ".pdf", ".json"
    )
    result_blob_client = blob_service_client.get_blob_client(
        container="ocr", blob=result_blob_name
    )

    json_data = json.dumps(ocr_result)
    result_blob_client.upload_blob(json_data, overwrite=True)

    return result_blob_client.url
