#!/usr/bin/env python3
"""
Upload test PDF to Azurite for DocPrepWorkflow testing.
"""

import os
from pathlib import Path
from azure.storage.blob import BlobServiceClient

# Azurite settings
AZURE_STORAGE_ACCOUNT_URL = os.environ["AZURE_STORAGE_ACCOUNT_URL"]
AZURE_STORAGE_ACCOUNT_KEY = os.environ["AZURE_STORAGE_ACCOUNT_KEY"]
CONTAINER_NAME = "uploads"
PDF_PATH = "examples/data/demands_sample.pdf"
BLOB_NAME = "demands_sample.pdf"


def upload_test_pdf():
    pdf_file = Path(PDF_PATH)

    blob_service_client = BlobServiceClient(
        account_url=AZURE_STORAGE_ACCOUNT_URL, credential=AZURE_STORAGE_ACCOUNT_KEY
    )

    # Create containers
    try:
        blob_service_client.get_container_client(CONTAINER_NAME).create_container()
        print(f"Created container: {CONTAINER_NAME}")
    except Exception as e:
        if "ContainerAlreadyExists" in str(e):
            print(f"Container {CONTAINER_NAME} already exists")
        else:
            print(f"Failed to create container {CONTAINER_NAME}: {e}")
    try:
        blob_service_client.get_container_client("images").create_container()
        print("Created container: images")
    except Exception as e:
        if "ContainerAlreadyExists" in str(e):
            print("Container images already exists")
        else:
            print(f"Failed to create container images: {e}")
    try:
        blob_service_client.get_container_client("ocr").create_container()
        print("Created container: ocr")
    except Exception as e:
        if "ContainerAlreadyExists" in str(e):
            print("Container ocr already exists")
        else:
            print(f"Failed to create container ocr: {e}")

    # Upload PDF
    print(f"Uploading: {BLOB_NAME}")
    blob_client = blob_service_client.get_blob_client(
        container=CONTAINER_NAME, blob=BLOB_NAME
    )

    with open(pdf_file, "rb") as data:
        blob_client.upload_blob(data, overwrite=True)
    print("Upload complete")

    return blob_client.url


if __name__ == "__main__":
    blob_url = upload_test_pdf()
    print(f"Blob URL: {blob_url}")
