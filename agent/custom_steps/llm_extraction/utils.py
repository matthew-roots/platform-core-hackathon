import os
import json
import textwrap
from typing import Any
from openai import AsyncAzureOpenAI
from azure.storage.blob.aio import BlobClient


def get_openai_client():
    endpoint = os.environ["AZURE_OPENAI_API_BASE"]
    subscription_key = os.environ["AZURE_OPENAI_API_KEY"]
    api_version = "2024-12-01-preview"

    return AsyncAzureOpenAI(
        api_version=api_version,
        azure_endpoint=endpoint,
        api_key=subscription_key,
    )


def prepare_messages(
    document_text: str, prompt: str, fields: list[dict[str, str]]
) -> list[dict[str, str]]:
    """Prepare messages for LLM field extraction.

    Args:
        document_text: The processed document text
        prompt: User-provided prompt for extraction
        fields: List of field objects with 'key' and 'description'

    Returns:
        List of message dictionaries for the LLM API
    """
    # Create structured prompt for field extraction
    field_descriptions = "\n".join(
        [f"- {field['key']}: {field['description']}" for field in fields]
    )

    system_prompt = textwrap.dedent(f"""
        You are a document analysis assistant. Extract the requested information 
        from the provided document text and return it as valid JSON.

        {prompt}

        Fields to extract:
        {field_descriptions}

        Return ONLY a JSON object with the field keys and extracted values. 
        If a field cannot be found, make something up. Don't leave it blank.
    """).strip()

    return [
        {
            "role": "system",
            "content": system_prompt,
        },
        {
            "role": "user",
            "content": f"Document text:\n\n{document_text}",
        },
    ]


def ocr_json_to_text(ocr_data: dict[str, Any]) -> str:
    """Convert OCR JSON data to readable text for LLM processing"""
    lines = ocr_data.get("lines", [])
    words = ocr_data.get("words", [])

    # Prefer lines over words for better text flow
    if lines:
        text_parts = []
        for line in lines:
            line_text = line.get("text", "").strip()
            if line_text:
                text_parts.append(line_text)
        return "\n".join(text_parts)

    # Fallback to words if no lines available
    elif words:
        text_parts = []
        for word in words:
            word_text = word.get("text", "").strip()
            if word_text:
                text_parts.append(word_text)
        return " ".join(text_parts)

    return ""


async def download_and_process_page(
    url: str, credential, page_num: int
) -> tuple[int, str]:
    """Download and process a single OCR JSON page"""
    async with BlobClient.from_blob_url(url, credential=credential) as blob_client:
        download_stream = await blob_client.download_blob()
        json_bytes = await download_stream.readall()
    ocr_data = json.loads(json_bytes)
    page_text = ocr_json_to_text(ocr_data)
    return (page_num, page_text)
