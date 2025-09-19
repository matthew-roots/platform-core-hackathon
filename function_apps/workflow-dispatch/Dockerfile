FROM python:3.13-slim-bookworm AS base

RUN apt-get update && apt-get install -y \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir uv

WORKDIR /home/site/wwwroot

COPY pyproject.toml uv.lock ./

RUN uv sync --frozen --no-dev

FROM mcr.microsoft.com/azure-functions/python:4-python3.13

ENV AzureWebJobsScriptRoot=/home/site/wwwroot \
    AzureFunctionsJobHost__Logging__Console__IsEnabled=true \
    FUNCTIONS_WORKER_RUNTIME=python \
    FUNCTIONS_EXTENSION_VERSION=~4 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN groupadd -r azurefunctions && useradd -r -g azurefunctions -u 1000 azurefunctions

WORKDIR /home/site/wwwroot

COPY --from=base --chown=azurefunctions:azurefunctions /home/site/wwwroot/.venv /home/site/wwwroot/.venv

COPY --chown=azurefunctions:azurefunctions . .

ENV PATH="/home/site/wwwroot/.venv/bin:$PATH"

USER azurefunctions

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:80/api/health || exit 1

EXPOSE 80