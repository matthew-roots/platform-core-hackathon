# Base stage with common dependencies
FROM python:3.13-slim AS base
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/
WORKDIR /app

# Copy only requirements first (leveraging Docker's caching mechanism)
COPY pyproject.toml .

# Install Python packages
RUN uv sync \
    --no-dev \
    --no-cache \
    --compile-bytecode

# Main worker stage
FROM base AS worker-main

COPY . .

ENTRYPOINT ["uv", "run", "--no-default-groups", "-m", "worker.run"]

# Doc Prep worker stage
FROM base AS worker-docprep

# Install Python packages
RUN uv sync \
    --group docprep \
    --no-dev \
    --no-cache \
    --compile-bytecode

COPY . .

ENTRYPOINT ["uv", "run", "--no-default-groups", "-m", "custom_steps.doc_prep.worker"]

# LLM Extraction worker stage
FROM base AS worker-extraction

# Install Python packages
RUN uv sync \
    --group ai \
    --no-dev \
    --no-cache \
    --compile-bytecode

COPY . .

ENTRYPOINT ["uv", "run", "--no-default-groups", "-m", "custom_steps.llm_extraction.worker"]
