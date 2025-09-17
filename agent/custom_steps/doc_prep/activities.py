"""
Document Processing Activities for Temporal workflows.

This module contains activities for:
- PDF splitting and processing
- Email (.eml) file parsing and content extraction
- OCR processing via AWS Textract
- File upload to Encore upload service
"""

import base64
import email
import json
import os
from io import BytesIO
from typing import Dict, List, Optional

import aiohttp
import boto3
import html2text
from azure.core.credentials import AzureNamedKeyCredential
from azure.storage.blob import BlobClient, BlobServiceClient
from email.message import EmailMessage
from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from temporalio import activity

# Configuration constants
ORGANIZATION_ID = os.environ["ORGANIZATION_ID"]
WORKSPACE_ID = os.environ["WORKSPACE_ID"]
ENCORE_API_URL = os.environ["ENCORE_API_URL"]
CREATED_BY = os.environ["CREATED_BY"]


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


@activity.defn
async def split_pdf(pdf_blob_url: str) -> List[str]:
    """
    Split a PDF file into individual pages and upload each page to blob storage.

    Args:
        pdf_blob_url: URL to the PDF file in Azure blob storage

    Returns:
        List of URLs to the individual page PDFs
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


@activity.defn
async def split_file(blob_url: str) -> List[Dict]:
    """
    Split a file from blob storage. For .eml, .msg, and .zip files, extract content and attachments.
    For other file types, returns the original blob URL.

    Args:
        blob_url: URL to the file in Azure blob storage

    Returns:
        List of upload API responses for each split file, or original blob URL for unsupported types
    """
    activity.logger.info(f"Splitting file from Blob URL: {blob_url}")

    # Download file
    _, credential = _get_azure_credentials()
    blob_client = BlobClient.from_blob_url(blob_url, credential=credential)
    file_data = blob_client.download_blob().readall()
    file_name = blob_client.blob_name

    # Check file extension
    file_extension = file_name.lower().split(".")[-1] if "." in file_name else ""

    # Handle files that are not .eml, .msg, or .zip
    if file_extension not in ["eml", "msg", "zip"]:
        activity.logger.info(
            f"File type .{file_extension} not supported for splitting, returning original URL"
        )
        return [{"publicUrl": blob_url}]

    # Handle non-email files (for now, only .eml is implemented)
    if not file_name.lower().endswith(".eml"):
        upload_response = await _upload_file_to_service(
            file_name, base64.b64encode(file_data).decode("utf-8")
        )
        return [upload_response]

    # Parse email and extract content
    msg = email.message_from_bytes(file_data)
    upload_responses = []

    # Convert email to PDF and upload
    email_pdf = _create_email_pdf(msg, file_name)
    if email_pdf:
        pdf_filename = file_name.replace(".eml", "_email_content.pdf")
        upload_response = await _upload_file_to_service(
            pdf_filename, base64.b64encode(email_pdf).decode("utf-8"), "application/pdf"
        )
        upload_responses.append(upload_response)

    # Extract and upload attachments
    for part in msg.walk():
        if part.get_content_disposition() == "attachment":
            filename = part.get_filename()
            if filename:
                attachment_data = part.get_payload(decode=True)
                if attachment_data:
                    upload_response = await _upload_file_to_service(
                        filename, base64.b64encode(attachment_data).decode("utf-8")
                    )
                    upload_responses.append(upload_response)

    return upload_responses


async def _upload_file_to_service(
    filename: str, file_data_b64: str, mime_type: Optional[str] = None
) -> Dict:
    """
    Upload a file to the Encore upload service.

    Args:
        filename: Name of the file
        file_data_b64: Base64 encoded file data
        mime_type: Optional MIME type

    Returns:
        Upload API response

    Raises:
        Exception: If upload fails
    """
    upload_url = f"{ENCORE_API_URL}/files"

    # Convert base64 back to binary for form-data upload
    file_data = base64.b64decode(file_data_b64)
    
    # Create form data
    data = aiohttp.FormData()
    data.add_field('organizationId', ORGANIZATION_ID)
    data.add_field('workspaceId', WORKSPACE_ID)
    data.add_field('createdBy', CREATED_BY)
    if mime_type:
        data.add_field('category', 'DOCUMENT_PROCESSING')
    
    # Add file data
    data.add_field('file', file_data, filename=filename, content_type=mime_type or 'application/octet-stream')

    activity.logger.info(f"Uploading {filename} to {upload_url}")

    async with aiohttp.ClientSession() as session:
        try:
            async with session.post(upload_url, data=data) as response:
                if response.status == 200:
                    result = await response.json()
                    activity.logger.info(f"Successfully uploaded: {filename}")
                    
                    # Map new response format to old format for compatibility
                    if result.get('files') and len(result['files']) > 0:
                        file_result = result['files'][0]
                        if file_result.get('success'):
                            storage_url = file_result.get('storageId')
                            # Fix localhost URL for container access
                            if storage_url and 'localhost:10000' in storage_url:
                                storage_url = storage_url.replace('localhost:10000', 'platform-azurite:10000')
                            return {"publicUrl": storage_url}
                        else:
                            error_msg = f"Upload failed for {filename}: {file_result.get('error', 'Unknown error')}"
                            activity.logger.error(error_msg)
                            raise Exception(error_msg)
                    else:
                        error_msg = f"Upload failed for {filename}: No files in response"
                        activity.logger.error(error_msg)
                        raise Exception(error_msg)
                else:
                    error_text = await response.text()
                    error_msg = f"Upload failed for {filename}: HTTP {response.status} - {error_text}"
                    activity.logger.error(error_msg)
                    raise Exception(error_msg)

        except aiohttp.ClientConnectorError as e:
            error_msg = (
                f"Connection error uploading {filename} to {upload_url}: {str(e)}"
            )
            activity.logger.error(error_msg)
            raise Exception(error_msg)
        except aiohttp.ClientTimeout as e:
            error_msg = f"Timeout error uploading {filename} to {upload_url}: {str(e)}"
            activity.logger.error(error_msg)
            raise Exception(error_msg)
        except Exception as e:
            error_msg = (
                f"Unexpected error uploading {filename} to {upload_url}: {str(e)}"
            )
            activity.logger.error(error_msg)
            raise Exception(error_msg)


def _create_email_pdf(msg: EmailMessage, original_filename: str) -> Optional[bytes]:
    """
    Create a PDF from email headers and body content using ReportLab.

    Args:
        msg: Parsed email message
        original_filename: Original filename for reference

    Returns:
        PDF bytes or None if creation fails
    """
    try:
        # Extract email headers
        subject = msg.get("Subject", "No Subject")
        from_addr = msg.get("From", "Unknown Sender")
        to_addr = msg.get("To", "Unknown Recipient")
        date = msg.get("Date", "Unknown Date")

        # Extract body content
        body_html = ""
        body_text = ""

        if msg.is_multipart():
            for part in msg.walk():
                content_type = part.get_content_type()
                if content_type == "text/html":
                    body_html = part.get_payload(decode=True).decode(
                        "utf-8", errors="ignore"
                    )
                elif content_type == "text/plain":
                    body_text = part.get_payload(decode=True).decode(
                        "utf-8", errors="ignore"
                    )
        else:
            if msg.get_content_type() == "text/html":
                body_html = msg.get_payload(decode=True).decode(
                    "utf-8", errors="ignore"
                )
            else:
                body_text = msg.get_payload(decode=True).decode(
                    "utf-8", errors="ignore"
                )

        # Convert HTML to plain text if needed
        if body_html and not body_text:
            h = html2text.HTML2Text()
            h.ignore_links = True
            body_text = h.handle(body_html)

        # Create PDF
        buffer = BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=inch,
            leftMargin=inch,
            topMargin=inch,
            bottomMargin=inch,
        )

        # Define styles
        styles = getSampleStyleSheet()
        normal_style = ParagraphStyle(
            "Normal", parent=styles["Normal"], fontSize=10, leading=12, spaceAfter=6
        )

        # Build PDF content
        story = []

        # Email headers
        story.append(Paragraph(f"<b>Subject:</b> {subject}", normal_style))
        story.append(Paragraph(f"<b>From:</b> {from_addr}", normal_style))
        story.append(Paragraph(f"<b>To:</b> {to_addr}", normal_style))
        story.append(Paragraph(f"<b>Date:</b> {date}", normal_style))
        story.append(
            Paragraph(f"<b>Original File:</b> {original_filename}", normal_style)
        )
        story.append(Spacer(1, 20))

        # Message body
        story.append(Paragraph("<b>Message Body:</b>", normal_style))
        story.append(Spacer(1, 6))

        body_content = body_text if body_text else "No content available"
        for paragraph in body_content.split("\n"):
            if paragraph.strip():
                # Escape HTML characters for safety
                escaped_paragraph = (
                    paragraph.replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                )
                story.append(Paragraph(escaped_paragraph, normal_style))
            else:
                story.append(Spacer(1, 6))

        # Generate PDF
        doc.build(story)
        buffer.seek(0)
        pdf_bytes = buffer.getvalue()
        buffer.close()

        return pdf_bytes

    except Exception as e:
        activity.logger.error(f"Error creating email PDF: {str(e)}")
        return None