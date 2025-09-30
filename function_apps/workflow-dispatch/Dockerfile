# This image is not supported on Apple Silicon, so we force amd64
FROM --platform=linux/amd64 mcr.microsoft.com/azure-functions/python:4-python3.12

ENV AzureWebJobsScriptRoot=/home/site/wwwroot \
    AzureFunctionsJobHost__Logging__Console__IsEnabled=true \
    AzureWebJobsFeatureFlags=EnableWorkerIndexing

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /home/site/wwwroot

COPY pyproject.toml uv.lock ./

RUN UV_PROJECT_ENVIRONMENT=/usr \
  /bin/uv sync --frozen --no-cache --no-dev --compile-bytecode

COPY . .

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:80/api/health || exit 1
