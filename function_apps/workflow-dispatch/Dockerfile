FROM python:3.13-slim AS build

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

ENV VIRTUAL_ENV=/home/packages/.venv \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt .

RUN uv venv $VIRTUAL_ENV && \
    uv pip install --no-cache -r requirements.txt

FROM mcr.microsoft.com/azure-functions/python:4-python3.13

ENV AzureWebJobsScriptRoot=/home/site/wwwroot \
    AzureFunctionsJobHost__Logging__Console__IsEnabled=true \
    AzureWebJobsFeatureFlags=EnableWorkerIndexing

RUN mkdir -p /home/site/wwwroot/.python_packages/lib/site-packages

WORKDIR /home/site/wwwroot

COPY --from=build /home/packages/.venv/lib/python3.13/site-packages \
    /home/site/wwwroot/.python_packages/lib/site-packages

COPY . .
