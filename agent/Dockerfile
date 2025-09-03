# Use an official lightweight Python image
FROM python:3.13-slim

# The installer requires curl (and certificates) to download the release archive
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    curl \
    ca-certificates

# Download the latest installer
ADD https://astral.sh/uv/install.sh /uv-installer.sh

# Run the installer then remove it
RUN sh /uv-installer.sh && rm /uv-installer.sh

# Ensure the installed binary is on the `PATH`
ENV PATH="/root/.local/bin/:$PATH"

# Set the working directory inside the container
WORKDIR /app

# Copy only requirements first (leveraging Docker's caching mechanism)
COPY pyproject.toml .

# Install Python packages
RUN uv sync \
    --no-dev \
    --no-cache \
    --compile-bytecode

# Cleanup pip and apt cache
RUN rm -rf /var/lib/apt/lists/* \
    && uv cache clean

# Copy the agent code
COPY . .

# Start the app
ENTRYPOINT ["uv", "run", "--no-default-groups", "-m", "worker.run"]
