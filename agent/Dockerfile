# Base stage with common dependencies
FROM python:3.13-slim AS base
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/
WORKDIR /app

# Main worker stage
FROM base AS worker-main
RUN uv pip install --system temporalio boto3 azure-storage-blob pypdf openai pyyaml jq jsonschema aiohttp python-dotenv azure-data-tables pycryptodome aiohttp reportlab html2text
COPY . .
CMD ["python", "-m", "worker.run"]

# Doc Prep worker stage
FROM base AS worker-docprep
RUN uv pip install --system temporalio boto3 azure-storage-blob pypdf openai aiohttp reportlab html2text
COPY . .
CMD ["python", "-m", "custom_steps.doc_prep.worker"]

# LLM Extraction worker stage
FROM base AS worker-extraction
RUN uv pip install --system temporalio boto3 azure-storage-blob pypdf openai aiohttp html2text reportlab
COPY . .
CMD ["python", "-m", "custom_steps.llm_extraction.worker"]
