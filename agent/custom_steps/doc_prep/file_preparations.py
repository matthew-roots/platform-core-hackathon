"""
File Preparation Activities for Temporal workflows.

This module contains activities for:
- File splitting and processing (emails, ZIP files)
- Email (.eml, .msg) file parsing and content extraction with recursive attachment processing
- ZIP file extraction with support for nested archives and extractable content
- File upload to Encore upload service

Features:
- Supports 16 file types: .jpeg, .jpg, .tif, .pdf, .png, .csv, .zip, .eml, .msg, .xls, .xlsx, .xlsb, .docx, .heic, .txt
- Recursive nesting support: ZIP containing EML, EML with ZIP attachments, nested ZIPs, etc.
- Robust error handling with graceful fallbacks
- Modern Python 3.9+ type annotations
"""

# Standard library imports
import asyncio
import base64
import logging
import mimetypes
import os
import re
import uuid
import zipfile
from io import BytesIO
from typing import List

# Third-party imports
import aiohttp
from azure.core.credentials import AzureNamedKeyCredential
from azure.storage.blob import BlobClient, BlobServiceClient
from bs4 import BeautifulSoup
import extract_msg
from mailparser import MailParser
from temporalio import activity

# Local imports
from .constants import (
    API_TIMEOUT_SECONDS,
    AttachmentContentDisposition,
    CREATED_BY,
    DOC_CONVERTER_API_URL,
    ENCORE_API_URL,
    EXTRACTABLE_EXTENSIONS,
    MSG_ENCODINGS,
    ORGANIZATION_ID,
    SUPPORTED_FILE_EXTENSIONS,
    UploadResponse,
    WORKSPACE_ID,
)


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
# FILE TYPE DETECTION & CLASSIFICATION HELPERS
# =============================================================================


def is_email_format(mime_type: str) -> bool:
    """
    Check if the given MIME type represents an email format.

    Args:
        mime_type (str): The MIME type to check

    Returns:
        bool: True if it's an email format, False otherwise
    """
    email_types = [
        "message/rfc822",
        "application/vnd.ms-outlook",
        "text/email",
        "application/email",
        "message/partial",
        "message/external-body",
        "multipart/mixed",
        "multipart/related",
        "multipart/alternative",
    ]

    mime_type_lower = mime_type.lower()
    return any(mime_type_lower.startswith(email_type) for email_type in email_types)


def classify_file_type(mime_type: str) -> str:
    """
    Classify file as 'structured' or 'image_only' based on MIME type.

    Args:
        mime_type (str): The MIME type of the file

    Returns:
        str: 'structured' or 'image_only'
    """
    mime_type = mime_type.lower()

    # Structured document types
    structured_types = [
        # Microsoft Word formats
        "application/msword",  # Legacy Word documents (.doc)
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",  # Word (.docx)
        # Microsoft Excel formats
        "application/vnd.ms-excel",  # Legacy Excel documents (.xls)
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",  # Excel (.xlsx)
        "application/vnd.ms-excel.sheet.macroenabled.12",  # Excel with macros (.xlsm)
        "application/vnd.ms-excel.sheet.binary.macroenabled.12",  # Excel binary with macros (.xlsb)
        # Microsoft PowerPoint formats
        "application/vnd.ms-powerpoint",  # Legacy PowerPoint documents (.ppt)
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",  # PowerPoint (.pptx)
        # Rich Text Format
        "application/rtf",  # Rich Text Format
        "text/rtf",  # Rich Text Format (alternative MIME type)
        # Structured data formats
        "application/xml",  # XML documents
        "application/json",  # JSON documents
        # CSV and text formats
        "text/",  # All text-based formats (includes csv, tsv, plain text, etc.)
        "application/csv",  # CSV files (alternative MIME type)
        "text/comma-separated-values",  # CSV files (alternative MIME type)
        "text/tab-separated-values",  # TSV files
        # Email formats
        "message/rfc822",  # Standard email format
        "application/vnd.ms-outlook",  # Outlook email files
        "text/email",  # Email text format
        "application/email",  # Email application format
        "message/partial",  # Partial email messages
        "message/external-body",  # External email body references
        # Multipart formats (emails and mixed content)
        "multipart/mixed",  # Multipart mixed content (emails with attachments)
        "multipart/related",  # Related multipart content
        "multipart/alternative",  # Alternative multipart content
    ]

    # Image types
    image_types = [
        "image/",
        "application/pdf",  # PDF can be considered structured but also contains images, only processing as image for now
    ]

    # Check if mime_type starts with any of the structured types
    for structured_type in structured_types:
        if mime_type.startswith(structured_type):
            return "structured"

    # Check if mime_type starts with any of the image types
    for image_type in image_types:
        if mime_type.startswith(image_type):
            return "image_only"

    # Default to structured for other types
    activity.logger.info(
        f"Unclassified MIME type: {mime_type}, defaulting to 'structured'"
    )
    return "structured"


# =============================================================================
# EMAIL PROCESSING HELPER FUNCTIONS
# =============================================================================


class MsgHandler:
    """Context manager for handling MSG files with encoding fallbacks."""

    def __init__(self, data, encodings=None):
        self.data = data
        self.encodings = encodings if encodings else MSG_ENCODINGS
        self.mail = None

    def __enter__(self):
        # Try opening the message with each encoding in the list
        for encoding in self.encodings:
            try:
                logging.info(f"Attempting to open MSG with encoding: {encoding}")
                self.mail = extract_msg.openMsg(self.data, overrideEncoding=encoding)
                if encoding is None and self.mail:
                    encoding = self.mail.stringEncoding
                # try to access mail body to check if encoding is correct
                _ = self.mail.body  # Access body but don't store it
                logging.info(f"Successfully opened msg email with {encoding} encoding")
                return self.mail  # Return the opened mail object

            except (
                BaseException
            ) as e:  # Catch BaseException to handle system exceptions too
                # Safe error message handling for potentially malformed exceptions
                try:
                    error_msg = str(e)
                    error_type = type(e).__name__
                except Exception:
                    error_msg = "Unable to stringify exception"
                    error_type = "Unknown"
                logging.warning(
                    f"Failed to open msg email with {encoding} encoding: {error_type}: {error_msg}"
                )

        # If none of the encodings work, raise an error
        err_message = "Could not open the message with any of the provided encodings."
        logging.error(err_message)
        raise ValueError(err_message)

    def __exit__(self, exc_type, exc_val, exc_tb):
        if self.mail:
            self.mail.close()

    @classmethod
    def open(cls, data, encodings=None):
        return cls(data, encodings)


def generate_html_header(mail: MailParser) -> str:
    """
    Generates an HTML formatted string that represents the header of an email message.

    Args:
        mail (MailParser): The mail object containing email details like from, to,
            subject, and date.

    Returns:
        str: An HTML string representing the email header, or an empty header with
            placeholders in case of any error.
    """
    try:
        from_email = mail.from_
        to_emails = ", ".join(
            [to[1] if isinstance(to, tuple) else to for to in mail.to]
        )
        subject = mail.subject
        date = mail.date

    except Exception as e:
        logging.warning(f"Error generating email header: {e}")
        from_email = ""
        to_emails = ""
        subject = ""
        date = ""

    return f"""
        <div>
            <strong>From:</strong> {from_email}<br>
            <strong>To:</strong> {to_emails}<br>
            <strong>Subject:</strong> {subject}<br>
            <strong>Date:</strong> {date}<br>
        </div><hr>
    """


def add_html_stylesheet(html_str: str) -> str:
    """
    Add a US Letter CSS stylesheet to the HTML string.

    Args:
        html_str (str): The HTML string to which the stylesheet will be added.

    Returns:
        str: The HTML string with the US Letter CSS stylesheet added.
    """
    us_letter_css = """<style>
    @page {
        size: letter;
        margin: 0;
    }
    @media screen {
        html, body {
            width: 8.5in;
            height: 11in;
            margin: 0;
        }
    }
    </style>"""

    soup = BeautifulSoup(html_str, "html.parser")
    head = soup.head

    if head:
        # Insert the stylesheet at the beginning of the <head>
        head.insert(0, BeautifulSoup(us_letter_css, "html.parser"))
        return str(soup)
    else:
        # If <head> is missing, create one and insert before <body>
        head_tag = BeautifulSoup(f"<head>{us_letter_css}</head>", "html.parser").head
        body = soup.body
        if body:
            body.insert_before(head_tag)
            return str(soup)
        else:
            # If <body> is also missing, just prepend the <head>
            return f"{us_letter_css}{html_str}"


def embed_html_attachments(html: str, attachments: list[dict] = None) -> str:
    """
    Embed attachments into an HTML string.

    Args:
        html (str): The HTML string to embed the attachments into.
        attachments (List[dict], optional): A list of email attachment data.

    Returns:
        str: The HTML string with the attachments embedded and <img> attributes cleaned.
    """
    if not attachments:
        return html

    soup = BeautifulSoup(html, "html.parser")
    img_map_by_src = dict()
    img_map_by_alt = dict()

    for img_tag in soup.find_all("img"):
        for attr in ["width", "height", "style"]:
            if attr in img_tag.attrs:
                del img_tag.attrs[attr]

        if img_tag.get("src"):
            img_map_by_src[img_tag["src"]] = img_tag

        if img_tag.get("alt"):
            img_map_by_alt[img_tag["alt"]] = img_tag

    unembedded_attachments = list()

    for attachment in attachments:
        # skip if not an inline attachment
        content_disposition = attachment.get("content-disposition", "")
        if content_disposition.startswith(AttachmentContentDisposition.ATTACHMENT):
            continue

        # skip if no content-id, encoding, or payload
        cid = attachment.get("content-id", "").strip("<>")
        filename = attachment.get("filename", "")
        encoding = attachment.get("content_transfer_encoding")
        payload = attachment.get("payload")
        if not all((cid, encoding, payload)):
            continue

        mime_type = attachment.get(
            "mail_content_type",
            mimetypes.guess_type(filename)[0] or "application/octet-stream",
        )

        if mime_type.startswith("image/"):
            try:
                # Note: fit_image_to_page function not provided in sample - using payload as-is
                pass
            except Exception as e:
                logging.warning(f"Failed to resize image {cid}: {e}")

            full_cid = f"cid:{cid}"
            if full_cid in img_map_by_src:
                img_tag = img_map_by_src[full_cid]
                img_tag["src"] = f"data:{mime_type};base64,{payload}"
                continue
            elif filename in img_map_by_alt:
                img_tag = img_map_by_alt[filename]
                img_tag["src"] = f"data:{mime_type};base64,{payload}"
                continue

        unembedded_attachments.append((cid, mime_type, payload))

    html = str(soup)

    # Try to handle unembedded attachments.
    for cid, mime_type, payload in unembedded_attachments:
        # replace cid with embedded payload
        html = html.replace(f"cid:{cid}", f"data:{mime_type};base64,{payload}")

    return html


def plaintext_to_html(mail: MailParser) -> str:
    """
    Convert plaintext email body to HTML format.

    Args:
        mail (MailParser): An instance of the MailParser class representing the email.

    Returns:
        str: HTML representation of the email body.
    """
    # Extract the plain text body from the email, replacing newline characters with <br> tags.
    body_text = mail.mail_partial.get("body", "")
    newline_rgx = re.compile(r"\r\n")
    body = newline_rgx.sub("<br>", body_text)

    # Create an HTML string with the formatted body.
    html = f"<html><head></head><body>{body}</body></html>"

    return html


async def _convert_html_to_pdf_via_api(html_content: str, filename: str) -> bytes:
    """
    Convert HTML content to PDF using the external document converter API.

    Args:
        html_content: HTML content as string
        filename: Original filename for reference and logging

    Returns:
        bytes: PDF content as bytes

    Raises:
        ValueError: If conversion fails or API returns non-200 status
        aiohttp.ClientError: If network/timeout errors occur
    """
    activity.logger.info(f"Converting HTML to PDF via API for {filename}")

    timeout = aiohttp.ClientTimeout(total=API_TIMEOUT_SECONDS)

    # Prepare form data
    form_data = aiohttp.FormData()
    form_data.add_field(
        "file",
        html_content.encode("utf-8"),
        filename=f"{filename}.html",
        content_type="text/html",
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
                        f"Successfully converted HTML to PDF for {filename}"
                    )
                    return pdf_data
                else:
                    error_text = await response.text()
                    raise ValueError(
                        f"HTML to PDF conversion API failed with status {response.status}: {error_text}"
                    )
    except aiohttp.ClientError as e:
        raise ValueError(f"Failed to connect to document conversion API: {e}")
    except Exception as e:
        raise ValueError(f"HTML to PDF conversion failed: {e}")


async def _convert_rtf_to_pdf_via_api(rtf_content: str, filename: str) -> bytes:
    """
    Convert RTF content to PDF using the document converter API.

    Args:
        rtf_content: RTF content as string
        filename: Original filename for reference

    Returns:
        bytes: PDF content as bytes

    Raises:
        ValueError: If conversion fails
    """
    activity.logger.info(f"Converting RTF to PDF via API for {filename}")

    timeout = aiohttp.ClientTimeout(total=60)  # 60-second timeout

    # Prepare form data
    form_data = aiohttp.FormData()
    # Handle both bytes and string content for RTF
    if isinstance(rtf_content, bytes):
        rtf_data = rtf_content
    elif isinstance(rtf_content, str):
        rtf_data = rtf_content.encode("utf-8")
    else:
        raise ValueError(f"RTF content must be bytes or str, got {type(rtf_content)}")

    form_data.add_field(
        "file",
        rtf_data,
        filename=f"{filename}.rtf",
        content_type="application/rtf",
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
                        f"Successfully converted RTF to PDF for {filename}"
                    )
                    return pdf_data
                else:
                    error_text = await response.text()
                    raise ValueError(
                        f"RTF to PDF conversion API failed with status {response.status}: {error_text}"
                    )
    except aiohttp.ClientError as e:
        raise ValueError(f"Failed to connect to document conversion API: {e}")
    except Exception as e:
        raise ValueError(f"RTF to PDF conversion failed: {e}")


# Note: extract_email_attachments function removed - replaced with MailParser-based processing


def get_file_extension(filename: str) -> str:
    """
    Extract file extension from filename in a case-insensitive manner.

    Args:
        filename: The filename to extract extension from

    Returns:
        The file extension (including the dot) in lowercase, or empty string if no extension
    """
    if not filename:
        return ""

    last_dot_index = filename.rfind(".")
    if last_dot_index == -1:
        return ""
    return filename[last_dot_index:].lower()


def get_mime_type_from_extension(extension: str) -> str:
    """
    Get MIME type from file extension using the TypeScript mapping.

    Args:
        extension: File extension (with or without dot)

    Returns:
        MIME type string
    """
    if not extension:
        return "application/octet-stream"

    if not extension.startswith("."):
        extension = "." + extension

    mime_type_map = {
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
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".heic": "image/heic",
        ".txt": "text/plain",
    }

    return mime_type_map.get(extension.lower(), "application/octet-stream")


# =============================================================================
# CORE PROCESSING FUNCTIONS
# =============================================================================


async def process_extractable_file(
    file_content: bytes, filename: str, mime_type: str
) -> list[dict]:
    """
    Process a single extractable file (email or ZIP) and return all resulting files.
    This function handles recursive extraction for nested files.

    Args:
        file_content: The file content as bytes
        filename: The filename
        mime_type: The MIME type of the file

    Returns:
        list[dict]: List of upload responses for all extracted/processed files
    """
    upload_responses = []
    file_extension = get_file_extension(filename)
    ext_without_dot = (
        file_extension[1:] if file_extension.startswith(".") else file_extension
    )

    try:
        if ext_without_dot == "eml":
            # Handle EML files - convert to HTML first
            activity.logger.info(f"Processing EML file: {filename}")

            try:
                # Parse EML file using MailParser - initialize from bytes
                mail = MailParser.from_bytes(file_content)
                activity.logger.info(f"Successfully parsed EML file {filename}")

                # Generate HTML content
                try:
                    html_header = generate_html_header(mail)
                    activity.logger.info(f"Generated HTML header for {filename}")
                except Exception as header_error:
                    activity.logger.error(
                        f"Error generating header for {filename}: {header_error}"
                    )
                    html_header = "<div><strong>Email Header</strong></div><hr>"

                # Get email body as HTML
                html_body = ""
                try:
                    if hasattr(mail, "text_html") and mail.text_html:
                        # Use HTML body if available
                        html_body = mail.text_html[0] if mail.text_html else ""
                        activity.logger.info(f"Using HTML body for {filename}")
                    elif hasattr(mail, "text_plain") and mail.text_plain:
                        # Convert plain text to HTML
                        html_body = plaintext_to_html(mail)
                        activity.logger.info(
                            f"Converted plain text to HTML for {filename}"
                        )
                    else:
                        activity.logger.warning(f"No body content found for {filename}")
                except Exception as body_error:
                    activity.logger.error(
                        f"Error extracting body for {filename}: {body_error}"
                    )
                    html_body = "<p>Error extracting email body</p>"

                # Combine header and body
                full_html = (
                    f"<html><head></head><body>{html_header}{html_body}</body></html>"
                )

                # Add CSS styling
                styled_html = add_html_stylesheet(full_html)

                # Embed attachments if available and valid
                try:
                    if (
                        hasattr(mail, "attachments")
                        and mail.attachments
                        and isinstance(mail.attachments, (list, dict))
                    ):
                        styled_html = embed_html_attachments(
                            styled_html, mail.attachments
                        )
                except Exception as attachment_error:
                    activity.logger.warning(
                        f"Failed to embed attachments for {filename}: {attachment_error}"
                    )
                    # Continue without embedding attachments

                # Convert HTML to PDF via API
                email_pdf = await _convert_html_to_pdf_via_api(styled_html, filename)
                pdf_filename = filename.replace(file_extension, "_email_content.pdf")
                upload_response = await _upload_file_to_service(
                    pdf_filename,
                    base64.b64encode(email_pdf).decode("utf-8"),
                    "application/pdf",
                )
                upload_responses.append(upload_response)

                # Process regular attachments (non-inline)
                if hasattr(mail, "attachments") and mail.attachments:
                    for attachment in mail.attachments:
                        if attachment.get("content-disposition", "").startswith(
                            "attachment"
                        ):
                            attachment_filename = attachment.get(
                                "filename", f"attachment_{uuid.uuid4().hex[:8]}"
                            )
                            attachment_content = base64.b64decode(
                                attachment.get("payload", "")
                            )
                            attachment_mime = attachment.get(
                                "mail_content_type", "application/octet-stream"
                            )

                            attachment_ext = get_file_extension(attachment_filename)
                            attachment_ext_without_dot = (
                                attachment_ext[1:]
                                if attachment_ext.startswith(".")
                                else attachment_ext
                            )

                            # If attachment is also extractable, process it recursively
                            if attachment_ext_without_dot in EXTRACTABLE_EXTENSIONS:
                                activity.logger.info(
                                    f"Found extractable attachment: {attachment_filename}"
                                )
                                nested_responses = await process_extractable_file(
                                    attachment_content,
                                    attachment_filename,
                                    attachment_mime,
                                )
                                upload_responses.extend(nested_responses)
                            else:
                                # Regular attachment - just upload it
                                upload_response = await _upload_file_to_service(
                                    attachment_filename,
                                    base64.b64encode(attachment_content).decode(
                                        "utf-8"
                                    ),
                                    attachment_mime,
                                )
                                upload_responses.append(upload_response)

            except Exception as e:
                activity.logger.error(f"Failed to process EML file {filename}: {e}")
                # Don't upload original EML files - downstream services can't handle them
                raise ValueError(f"EML processing failed for {filename}: {e}")

        elif ext_without_dot == "msg":
            # Handle MSG files - try RTF first, fallback to RTF
            activity.logger.info(f"Processing MSG file: {filename}")

            try:
                activity.logger.info(
                    f"About to open MSG file directly with extract_msg: {filename}"
                )
                # Try direct approach without MsgHandler to isolate the issue
                msg_file = extract_msg.openMsg(file_content)
                activity.logger.info(f"Successfully opened MSG file: {filename}")

                # Try to get RTF body first (preserves structure better)
                rtf_content = None
                html_content = None

                if hasattr(msg_file, "rtfBody") and msg_file.rtfBody:
                    rtf_content = msg_file.rtfBody
                    activity.logger.info(f"Using RTF content for {filename}")
                elif hasattr(msg_file, "htmlBody") and msg_file.htmlBody:
                    html_content = msg_file.htmlBody
                    activity.logger.info(f"Using HTML content for {filename}")
                elif hasattr(msg_file, "body") and msg_file.body:
                    # Convert plain text to HTML
                    plain_body = msg_file.body
                    html_content = f"<html><head></head><body><pre>{plain_body}</pre></body></html>"
                    activity.logger.info(f"Using plain text content for {filename}")

                # Convert to PDF via API
                email_pdf = None
                if rtf_content:
                    try:
                        email_pdf = await _convert_rtf_to_pdf_via_api(
                            rtf_content, filename
                        )
                    except Exception as e:
                        activity.logger.warning(
                            f"RTF conversion failed for {filename}, trying HTML: {e}"
                        )
                        if html_content:
                            email_pdf = await _convert_html_to_pdf_via_api(
                                html_content, filename
                            )
                elif html_content:
                    email_pdf = await _convert_html_to_pdf_via_api(
                        html_content, filename
                    )

                if email_pdf:
                    pdf_filename = filename.replace(
                        file_extension, "_email_content.pdf"
                    )
                    upload_response = await _upload_file_to_service(
                        pdf_filename,
                        base64.b64encode(email_pdf).decode("utf-8"),
                        "application/pdf",
                    )
                    upload_responses.append(upload_response)
                else:
                    raise ValueError(
                        f"No content could be extracted from MSG file {filename}"
                    )

                # Process MSG attachments
                if hasattr(msg_file, "attachments") and msg_file.attachments:
                    for attachment in msg_file.attachments:
                        attachment_filename = (
                            attachment.longFilename
                            or attachment.shortFilename
                            or f"attachment_{uuid.uuid4().hex[:8]}"
                        )
                        attachment_content = attachment.data

                        # Guess MIME type from filename
                        attachment_mime = (
                            mimetypes.guess_type(attachment_filename)[0]
                            or "application/octet-stream"
                        )

                        attachment_ext = get_file_extension(attachment_filename)
                        attachment_ext_without_dot = (
                            attachment_ext[1:]
                            if attachment_ext.startswith(".")
                            else attachment_ext
                        )

                        # Check if attachment has a supported file extension
                        if attachment_ext not in SUPPORTED_FILE_EXTENSIONS:
                            activity.logger.warning(
                                f"Skipping unsupported attachment format: {attachment_filename} "
                                f"(extension: {attachment_ext}). "
                                f"Supported formats: {', '.join(SUPPORTED_FILE_EXTENSIONS)}"
                            )
                            continue

                        # If attachment is also extractable, process it recursively
                        if attachment_ext_without_dot in EXTRACTABLE_EXTENSIONS:
                            activity.logger.info(
                                f"Found extractable attachment: {attachment_filename}"
                            )
                            nested_responses = await process_extractable_file(
                                attachment_content,
                                attachment_filename,
                                attachment_mime,
                            )
                            upload_responses.extend(nested_responses)
                        else:
                            # Regular attachment - just upload it
                            upload_response = await _upload_file_to_service(
                                attachment_filename,
                                base64.b64encode(attachment_content).decode("utf-8"),
                                attachment_mime,
                            )
                            upload_responses.append(upload_response)

                # Close the MSG file
                if hasattr(msg_file, "close"):
                    msg_file.close()

            except Exception as e:
                # Safe error message handling for potentially malformed exceptions
                try:
                    error_msg = str(e)
                    error_type = type(e).__name__
                except Exception:
                    error_msg = "Unable to stringify exception"
                    error_type = "Unknown"

                activity.logger.error(
                    f"Failed to process MSG file {filename}: {error_type}: {error_msg}"
                )
                # Don't upload original MSG files - downstream services can't handle them
                raise ValueError(f"MSG processing failed for {filename}: {error_msg}")

        elif ext_without_dot == "zip":
            # Handle ZIP files
            activity.logger.info(f"Processing ZIP file: {filename}")

            extracted_files = extract_zip_files(file_content, filename)

            # Process each extracted file (they might be extractable too!)
            for extracted_file in extracted_files:
                extracted_ext = get_file_extension(extracted_file["filename"])
                extracted_ext_without_dot = (
                    extracted_ext[1:]
                    if extracted_ext.startswith(".")
                    else extracted_ext
                )

                # If extracted file is also extractable, process it recursively
                if extracted_ext_without_dot in EXTRACTABLE_EXTENSIONS:
                    activity.logger.info(
                        f"Found extractable file in ZIP: {extracted_file['filename']}"
                    )
                    nested_responses = await process_extractable_file(
                        extracted_file["content"],
                        extracted_file["filename"],
                        extracted_file["content_type"],
                    )
                    upload_responses.extend(nested_responses)
                else:
                    # Regular file - just upload it
                    upload_response = await _upload_file_to_service(
                        extracted_file["filename"],
                        base64.b64encode(extracted_file["content"]).decode("utf-8"),
                        extracted_file["content_type"],
                    )
                    upload_responses.append(upload_response)
        else:
            # Not extractable - just upload the original file
            upload_response = await _upload_file_to_service(
                filename, base64.b64encode(file_content).decode("utf-8"), mime_type
            )
            upload_responses.append(upload_response)

    except Exception as e:
        activity.logger.error(f"Error processing extractable file {filename}: {e}")
        # For email and archive files, don't upload original - downstream can't handle them
        if filename.lower().endswith((".eml", ".msg", ".zip")):
            raise ValueError(f"Failed to process {filename}: {e}")
        # For other extractable files, upload original as fallback
        upload_response = await _upload_file_to_service(
            filename, base64.b64encode(file_content).decode("utf-8"), mime_type
        )
        upload_responses.append(upload_response)

    return upload_responses


def extract_zip_files(file_data: bytes, original_filename: str) -> list[dict[str, any]]:
    """
    Extract files from a ZIP archive and return metadata for each file.
    Note: This function only extracts - recursive processing is handled by process_extractable_file.

    Args:
        file_data (bytes): The ZIP file data
        original_filename (str): Original ZIP filename for logging

    Returns:
        list[dict[str, any]]: List of extracted file metadata dictionaries
    """
    extracted_files = []

    try:
        with zipfile.ZipFile(BytesIO(file_data), "r") as zip_ref:
            for file_info in zip_ref.infolist():
                # Skip directories
                if file_info.is_dir():
                    continue

                # Get the filename without directory structure
                filename = os.path.basename(file_info.filename)
                if not filename:  # Skip empty filenames
                    continue

                # Check if file extension is supported
                file_extension = get_file_extension(filename)
                if file_extension not in SUPPORTED_FILE_EXTENSIONS:
                    activity.logger.info(
                        f"Skipping unsupported file type in ZIP: {filename} (extension: {file_extension})"
                    )
                    continue

                try:
                    # Extract file content
                    file_content = zip_ref.read(file_info)

                    # Determine MIME type
                    mime_type = get_mime_type_from_extension(file_extension)

                    file_metadata = {
                        "filename": filename,
                        "content_type": mime_type,
                        "content": file_content,
                        "size": len(file_content),
                        "is_structured": classify_file_type(mime_type) == "structured",
                        "original_zip": original_filename,
                    }
                    extracted_files.append(file_metadata)

                except Exception as e:
                    activity.logger.error(
                        f"Error extracting file {filename} from ZIP {original_filename}: {e}"
                    )
                    continue

    except Exception as e:
        activity.logger.error(f"Error extracting ZIP file {original_filename}: {e}")

    return extracted_files


@activity.defn(name="split_file")
async def split_file(blob_url: str) -> List[UploadResponse]:
    """
    Main activity function that processes files from Azure Blob Storage.

    This function handles:
    - Email files (.eml, .msg): Converts to PDF via external API
    - ZIP archives: Extracts and processes nested content recursively
    - Other structured documents: Processes based on MIME type

    Args:
        blob_url: The Azure Blob Storage URL of the file to process

    Returns:
        List[UploadResponse]: List of upload response dictionaries for processed files

    Raises:
        ValueError: If processing fails for email/archive files (no fallback upload)
        Exception: For other critical processing errors
    """
    activity.logger.info(f"Splitting file from Blob URL: {blob_url}")

    # Download file
    _, credential = _get_azure_credentials()
    blob_client = BlobClient.from_blob_url(blob_url, credential=credential)
    file_data = blob_client.download_blob().readall()
    file_name = blob_client.blob_name

    # Check file extension
    file_extension = get_file_extension(file_name)
    if not file_extension:
        activity.logger.warning(f"File {file_name} has no extension")
        return [{"publicUrl": blob_url}]

    # Remove the dot from extension for comparison
    ext_without_dot = (
        file_extension[1:] if file_extension.startswith(".") else file_extension
    )

    # Handle files that are not extractable
    if ext_without_dot not in EXTRACTABLE_EXTENSIONS:
        activity.logger.info(
            f"File type {file_extension} not supported for splitting, returning original URL"
        )
        return [{"publicUrl": blob_url}]

    try:
        # Get MIME type for the file
        mime_type = get_mime_type_from_extension(file_extension)

        # Use the new recursive processing function
        activity.logger.info(f"Processing file: {file_name} (MIME type: {mime_type})")
        upload_responses = await process_extractable_file(
            file_data, file_name, mime_type
        )
        activity.logger.info(
            f"Successfully processed {file_name}, generated {len(upload_responses)} files"
        )

    except Exception as e:
        # Safe error message handling for potentially malformed exceptions
        try:
            error_msg = str(e)
        except Exception:
            error_msg = f"Exception of type {type(e).__name__}"

        activity.logger.error(f"Error processing file {file_name}: {error_msg}")
        # For email and archive files, fail completely - downstream can't handle them
        if file_name.lower().endswith((".eml", ".msg", ".zip")):
            raise ValueError(f"Failed to process {file_name}: {error_msg}")
        # Return original file if processing fails for other file types
        return [{"publicUrl": blob_url}]

    # If no files were extracted, check if it's an email/zip file
    if not upload_responses:
        if file_name.lower().endswith((".eml", ".msg", ".zip")):
            error_msg = f"No content could be extracted from {file_name} - file may be corrupted or empty"
            activity.logger.error(f"Email/archive processing failed: {error_msg}")
            raise ValueError(error_msg)
        activity.logger.info(
            f"No files extracted from {file_name}, returning original URL"
        )
        return [{"publicUrl": blob_url}]

    return upload_responses


async def _upload_file_to_service(
    filename: str, file_data_b64: str, mime_type: str | None = None
) -> dict:
    """
    Upload a file to the Encore upload service.

    Args:
        filename: Name of the file
        file_data_b64: Base64 encoded file data
        mime_type: Optional MIME type

    Returns:
        dict: Upload API response

    Raises:
        Exception: If upload fails
    """
    upload_url = f"{ENCORE_API_URL}/files"

    # Convert base64 back to binary for form-data upload
    file_data = base64.b64decode(file_data_b64)

    # Create form data
    data = aiohttp.FormData()
    data.add_field("organizationId", ORGANIZATION_ID)
    data.add_field("workspaceId", WORKSPACE_ID)
    data.add_field("createdBy", CREATED_BY)
    if mime_type:
        data.add_field("category", "DOCUMENT_PROCESSING")

    # Add file data
    data.add_field(
        "file",
        file_data,
        filename=filename,
        content_type=mime_type or "application/octet-stream",
    )

    activity.logger.info(f"Uploading {filename} to {upload_url}")

    async with aiohttp.ClientSession() as session:
        try:
            async with session.post(upload_url, data=data) as response:
                if response.status == 200:
                    result = await response.json()
                    activity.logger.info(f"Successfully uploaded: {filename}")

                    # Map new response format to old format for compatibility
                    if result.get("files") and len(result["files"]) > 0:
                        file_result = result["files"][0]
                        if file_result.get("success"):
                            storage_url = file_result.get("storageId")
                            # Fix localhost URL for container access
                            if storage_url and "localhost:10000" in storage_url:
                                storage_url = storage_url.replace(
                                    "localhost:10000", "platform-azurite:10000"
                                )
                            return {"publicUrl": storage_url}
                        else:
                            error_msg = f"Upload failed for {filename}: {file_result.get('error', 'Unknown error')}"
                            activity.logger.error(error_msg)
                            raise Exception(error_msg)
                    else:
                        error_msg = (
                            f"Upload failed for {filename}: No files in response"
                        )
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
        except asyncio.TimeoutError as e:
            error_msg = f"Timeout error uploading {filename} to {upload_url}: {str(e)}"
            activity.logger.error(error_msg)
            raise Exception(error_msg)
        except aiohttp.ServerTimeoutError as e:
            error_msg = (
                f"Server timeout error uploading {filename} to {upload_url}: {str(e)}"
            )
            activity.logger.error(error_msg)
            raise Exception(error_msg)
        except Exception as e:
            error_msg = (
                f"Unexpected error uploading {filename} to {upload_url}: {str(e)}"
            )
            activity.logger.error(error_msg)
            raise Exception(error_msg)


# =============================================================================\n# PRODUCTION NOTES\n# =============================================================================\n#\n# This module has been cleaned up for production deployment with the following\n# key characteristics:\n#\n# 1. ROBUST ERROR HANDLING: Email (.eml, .msg) and archive (.zip) files that\n#    fail processing will raise exceptions rather than falling back to uploading\n#    the original file, as downstream services cannot handle these formats.\n#\n# 2. EXTERNAL API INTEGRATION: Uses LibreOffice-based document conversion API\n#    for HTML/RTF to PDF conversion, with proper timeout and error handling.\n#\n# 3. RECURSIVE PROCESSING: Supports nested archives and emails with attachments,\n#    handling complex document structures automatically.\n#\n# 4. MODERN ASYNC PATTERNS: Uses async/await throughout with proper exception\n#    propagation and resource management.\n#\n# 5. COMPREHENSIVE LOGGING: Provides detailed logging for debugging and monitoring\n#    in production environments.\n#\n# DEPRECATED FUNCTIONS REMOVED:\n# - extract_email_attachments: Replaced with MailParser-based processing\n# - _create_email_pdf: Replaced with external API-based PDF conversion\n#\n# ENVIRONMENT DEPENDENCIES:\n# - DOC_CONVERTER_API_URL: External LibreOffice-based conversion service\n# - ENCORE_API_URL: File upload service endpoint\n# - Azure Blob Storage credentials for file retrieval\n#\n# =============================================================================
