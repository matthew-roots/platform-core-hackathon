from temporalio import activity
import boto3
import os
import json
from io import BytesIO
from azure.storage.blob.aio import BlobServiceClient, BlobClient
from azure.core.credentials import AzureNamedKeyCredential
from pypdf import PdfReader, PdfWriter


@activity.defn
async def split_pdf(pdf_blob_url: str) -> list[str]:
    # Use Azure SDK to parse URL and download PDF
    activity.logger.info(f"Splitting PDF from Blob URL: {pdf_blob_url}")
    # TODO: Use BlobClient.from_connection_string if possible
    account_name = os.environ["AZURE_STORAGE_ACCOUNT_URL"].split("/").pop()
    account_key = os.environ["AZURE_STORAGE_ACCOUNT_KEY"]
    credential = AzureNamedKeyCredential(account_name, account_key)

    # Use async context managers for blob clients
    async with BlobClient.from_blob_url(
        pdf_blob_url, credential=credential
    ) as blob_client:
        # Validate PDF extension
        if not blob_client.blob_name.lower().endswith(".pdf"):
            raise ValueError("File must be a PDF")

        # Download PDF data
        download_stream = await blob_client.download_blob()
        pdf_data = await download_stream.readall()

    # Split PDF into pages
    reader = PdfReader(BytesIO(pdf_data))
    page_urls = []

    # Create service client once outside the loop with async context manager
    async with BlobServiceClient(
        account_url=os.environ["AZURE_STORAGE_ACCOUNT_URL"], credential=credential
    ) as blob_service_client:
        # Create container if it doesn't exist
        container_client = blob_service_client.get_container_client("images")
        container_exists = await container_client.exists()
        if not container_exists:
            await container_client.create_container()

        for page_num, page in enumerate(reader.pages):
            writer = PdfWriter()
            writer.add_page(page)

            # Write page to memory
            page_buffer = BytesIO()
            writer.write(page_buffer)
            page_buffer.seek(0)

            # Upload page to blob storage
            page_blob_name = f"page_{page_num}_{os.urandom(8).hex()}.pdf"
            page_blob_client = blob_service_client.get_blob_client(
                container="images", blob=page_blob_name
            )

            await page_blob_client.upload_blob(page_buffer.getvalue(), overwrite=True)
            page_urls.append(page_blob_client.url)

    return page_urls


@activity.defn
async def run_ocr(page_blob_url: str) -> str:
    # Use Azure SDK to parse URL and download page
    activity.logger.info(f"Running OCR from Blob URL: {page_blob_url}")
    account_name = os.environ["AZURE_STORAGE_ACCOUNT_URL"].split("/").pop()
    account_key = os.environ["AZURE_STORAGE_ACCOUNT_KEY"]
    credential = AzureNamedKeyCredential(account_name, account_key)

    # Download page data using async blob client
    async with BlobClient.from_blob_url(
        page_blob_url, credential=credential
    ) as blob_client:
        download_stream = await blob_client.download_blob()
        page_data = await download_stream.readall()

        # Get blob name for result file naming
        blob_name = blob_client.blob_name

    # Run OCR with Textract
    textract_client = boto3.client(
        "textract",
        aws_access_key_id=os.environ["TEXTRACT_ACCESS_KEY"],
        aws_secret_access_key=os.environ["TEXTRACT_SECRET_KEY"],
        region_name=os.environ["TEXTRACT_REGION"],
    )

    response = textract_client.detect_document_text(Document={"Bytes": page_data})

    # Extract words and lines from Textract response
    words = []
    lines = []

    for block in response.get("Blocks", []):
        if block["BlockType"] == "WORD":
            words.append(
                {
                    "text": block.get("Text", ""),
                    "confidence": block.get("Confidence", 0),
                    "geometry": block.get("Geometry", {}),
                }
            )
        elif block["BlockType"] == "LINE":
            lines.append(
                {
                    "text": block.get("Text", ""),
                    "confidence": block.get("Confidence", 0),
                    "geometry": block.get("Geometry", {}),
                }
            )

    ocr_result = {"words": words, "lines": lines, "page_count": 1}

    # Save OCR result to blob storage using async service client
    result_blob_name = blob_name.replace(".pdf", ".json")
    async with BlobServiceClient(
        account_url=os.environ["AZURE_STORAGE_ACCOUNT_URL"],
        credential=credential,
    ) as blob_service_client:
        # Create container if it doesn't exist
        # TODO: This should not be required. Containers should already
        # exist during infra setup, perhaps in docker compose.
        container_client = blob_service_client.get_container_client("ocr")
        container_exists = await container_client.exists()
        if not container_exists:
            await container_client.create_container()

        result_blob_client = blob_service_client.get_blob_client(
            container="ocr", blob=result_blob_name
        )

        # Upload JSON data
        json_data = json.dumps(ocr_result)
        await result_blob_client.upload_blob(json_data, overwrite=True)

        return result_blob_client.url
