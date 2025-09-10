from temporalio import activity
from typing import Any
import os
import json
from azure.core.credentials import AzureNamedKeyCredential
from .utils import (
    prepare_messages,
    get_openai_client,
    download_and_process_page,
)
import asyncio


@activity.defn
async def download_ocr_json(json_blob_urls: list[str]) -> str:
    """Download all OCR JSON blobs, parse them, convert to text, and concatenate"""
    if not json_blob_urls:
        return ""

    # Set up Azure credentials
    account_name = os.environ["AZURE_STORAGE_ACCOUNT_URL"].split("/")[-1]
    account_key = os.environ["AZURE_STORAGE_ACCOUNT_KEY"]
    credential = AzureNamedKeyCredential(account_name, account_key)

    # Download all pages concurrently
    tasks = [
        download_and_process_page(url, credential, i)
        for i, url in enumerate(json_blob_urls)
    ]
    page_results = await asyncio.gather(*tasks)

    # Sort by page number and build document
    page_results.sort(key=lambda x: x[0])
    document_pages = []

    for page_num, page_text in page_results:
        if page_text.strip():
            if len(json_blob_urls) > 1:
                document_pages.append(f"=== Page {page_num + 1} ===")
            document_pages.append(page_text)

    return "\n\n".join(document_pages)


@activity.defn
async def extract_with_llm(extraction_input: dict[str, Any]) -> dict[str, Any]:
    """Use LLM to extract specific fields from document text based on prompt"""
    document_text = extraction_input["json_data"]
    prompt = extraction_input["prompt"]
    fields = extraction_input["fields"]

    # TODO: Model name should be loaded from the node inputs.

    messages = prepare_messages(document_text, prompt, fields)
    deployment = "gpt-5-2025-08-07"

    async with get_openai_client() as client:
        response = await client.chat.completions.create(
            messages=messages,
            max_completion_tokens=16384,
            model=deployment,
        )

    try:
        extracted_fields = json.loads(response.choices[0].message.content)
        return {"extracted_fields": extracted_fields}
    except json.JSONDecodeError:
        return {"extracted_fields": {}, "error": "Invalid JSON response"}
