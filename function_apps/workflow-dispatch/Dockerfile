FROM mcr.microsoft.com/azure-functions/python:4-python3.12

ENV AzureWebJobsScriptRoot=/home/site/wwwroot \
    AzureFunctionsJobHost__Logging__Console__IsEnabled=true \
    AzureWebJobsFeatureFlags=EnableWorkerIndexing

RUN apt-get update && apt-get install -y \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/* \
    && curl -LsSf https://astral.sh/uv/install.sh | sh

WORKDIR /home/site/wwwroot

COPY --from=build /home/packages/.venv/lib/python3.13/site-packages \
    /home/site/wwwroot/.python_packages/lib/site-packages

COPY . .

RUN UV_PROJECT_ENVIRONMENT=/usr /home/.local/bin/uv sync --frozen --no-cache

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:80/api/health || exit 1

EXPOSE 80
