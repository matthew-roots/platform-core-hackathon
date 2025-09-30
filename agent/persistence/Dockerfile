FROM node:20-slim

# Install system dependencies for Prisma
RUN apt-get update && apt-get install -y \
    openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (including dev dependencies for tsx)
RUN npm ci

# Copy source code
COPY . .

# Copy schema from services directory at runtime if needed
# Note: This will be handled by the startup script, just ensure it exists
RUN if [ ! -f "schema.prisma" ]; then \
        echo 'generator client { provider = "prisma-client-js"; output = "./client" }' > schema.prisma; \
        echo 'datasource db { provider = "postgresql"; url = env("DATABASE_URL") }' >> schema.prisma; \
    fi

# Generate Prisma client (will be regenerated at startup if schema changes)
RUN npx prisma generate

# Set environment variables
ENV NODE_ENV=production
ENV TEMPORAL_ADDRESS=temporal-server:7233
ENV TEMPORAL_NAMESPACE=default

# Create non-root user
RUN groupadd -r persistence && useradd -r -g persistence persistence
RUN chown -R persistence:persistence /app
USER persistence

# Use tsx to run TypeScript directly (like the shell script does)
CMD ["npx", "tsx", "worker.ts"]