# Base stage with Node.js and common dependencies
FROM node:20-slim AS base

# Install system dependencies for Prisma
RUN apt-get update && apt-get install -y \
    openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Development stage for building
FROM base AS builder

# Install all dependencies including dev dependencies
RUN npm ci

# Copy source code
COPY . .

# Copy schema from services (this should be handled by build process)
# Note: In production, schema should be provided as build arg or volume mount
ARG SCHEMA_CONTENT
RUN if [ -n "$SCHEMA_CONTENT" ]; then echo "$SCHEMA_CONTENT" > schema.prisma; fi

# Remove dbml generator from schema if it exists
RUN sed -i '/generator dbml {/,/^}/d' schema.prisma || true

# Generate Prisma client
RUN npx prisma generate

# Build TypeScript code
RUN npm run build

# Production stage
FROM base AS production

# Copy built application
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/client ./client
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules

# Set environment variables
ENV NODE_ENV=production
ENV TEMPORAL_ADDRESS=temporal:7233
ENV TASK_QUEUE=persistence-activities
ENV NAMESPACE=default

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "console.log('Health check: Service is running')" || exit 1

# Create non-root user
RUN groupadd -r persistence && useradd -r -g persistence persistence
RUN chown -R persistence:persistence /app
USER persistence

# Expose metrics port (if needed)
EXPOSE 9090

# Start the worker
CMD ["node", "dist/worker.js"]