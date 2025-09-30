"""
Constants for doc_prep module.

This module contains all configuration constants, environment variables,
and type aliases used across the doc_prep document processing activities.
"""

import os
from typing import Any, Dict, List

# =============================================================================
# TYPE ALIASES
# =============================================================================

UploadResponse = Dict[str, Any]
FileMetadata = Dict[str, Any]
AttachmentList = List[Dict[str, Any]]

# =============================================================================
# ENVIRONMENT VARIABLES (REQUIRED)
# =============================================================================

try:
    ORGANIZATION_ID = os.environ["ORGANIZATION_ID"]
    WORKSPACE_ID = os.environ["WORKSPACE_ID"]
    ENCORE_API_URL = os.environ["ENCORE_API_URL"]
    CREATED_BY = os.environ["CREATED_BY"]
    DOC_CONVERTER_API_URL = os.environ["DOC_CONVERTER_API_URL"]
except KeyError as e:
    raise RuntimeError(f"Required environment variable {e} is not set") from e

# =============================================================================
# PROCESSING CONSTANTS
# =============================================================================

# API and file size limits
API_TIMEOUT_SECONDS = 60
MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024  # 100MB

# Supported file extensions for processing (matches TypeScript frontend validation)
SUPPORTED_FILE_EXTENSIONS = [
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
]

# Extensions that require content extraction/splitting (vs. returning original URL)
EXTRACTABLE_EXTENSIONS = ["eml", "msg", "zip"]

# MSG file encoding options for extract_msg
MSG_ENCODINGS = [None, "utf-8", "utf-16", "latin1", "cp1252", "ascii"]

# =============================================================================
# CONTENT DISPOSITION CONSTANTS
# =============================================================================


class AttachmentContentDisposition:
    """Constants for attachment content disposition types."""

    ATTACHMENT = "attachment"
    INLINE = "inline"
