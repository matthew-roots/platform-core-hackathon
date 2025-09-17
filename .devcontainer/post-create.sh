#!/usr/bin/env zsh
set -e -o pipefail

# your setup here
# If you really must source zsh config, do it explicitly:
# source "$HOME/.zshrc"


# #!/bin/bash

# Make script executable
# chmod +x "$0"

# DevContainers Theme
git config devcontainers-theme.show-dirty 1

echo "🚀 Setting up Platform Core development environment..."

# CD into the workspace directory
cd /workspaces/platform-core

# Set up environment variables to match docker-compose
export NODE_ENV=development
export TEMPORAL_ADDRESS=temporal:7233
export TEMPORAL_CLI_ADDRESS=temporal:7233
export AZURE_STORAGE_CONNECTION_STRING="DefaultEndpointsProtocol=http;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;AccountName=devstoreaccount1;BlobEndpoint=http://platform-azurite:10000/devstoreaccount1;QueueEndpoint=http://platform-azurite:10001/devstoreaccount1;TableEndpoint=http://platform-azurite:10002/devstoreaccount1;"

# Install Encore CLI if not already installed
export ENCORE_VERSION=$(cat services/package.json | jq -r '.dependencies.["encore.dev"]' | sed 's/\^//')
bash tools/scripts/install-encore.sh
# export ENCORE_INSTALL="/home/roots/.encore"
# export PATH="$ENCORE_INSTALL/bin:$PATH"
echo 'export ENCORE_INSTALL="$HOME/.encore"' >> ~/.zshrc
echo 'export PATH="$HOME/.encore/bin:$PATH"' >> ~/.zshrc
. ~/.zshrc # sourcing in sh
echo "✅ Installed Encore version: $ENCORE_VERSION"

# Install Node dependencies
echo "Installing node dependencies..."
node --version
npm --version
pnpm --version
echo 'export PNPM_HOME="$HOME/.local/share/pnpm"' >> ~/.zshrc
echo 'export PATH="$PNPM_HOME:$PATH"' >> ~/.zshrc
. ~/.zshrc # sourcing in sh
pnpm install -g typescript
pnpm install

# Setup Prisma if needed
echo "🗄️  Setting up Prisma..."
cd services
make local-secrets
make db-generate
make db-migrate
echo "✅ Prisma setup complete"
cd ..

echo "🎉 Development environment setup complete!"
echo ""
echo "Available services:"
echo "  - Temporal UI: http://localhost:8233"
echo "  - Temporal Server: localhost:7233"
echo "  - PostgreSQL (Temporal): localhost:5432"
echo "  - Azurite Blob: http://localhost:10000"
echo "  - Azurite Queue: http://localhost:10001"  
echo "  - Azurite Table: http://localhost:10002"
echo "  - Encore Dashboard: http://localhost:9400 (when running)"
echo "  - Encore Database: http://localhost:5432 (when running)"
echo "  - Prisma Studio: http://localhost::9500/core?sslmode=disable (run `make db-url`)"
echo "  - Frontend Dev Server: http://localhost:5173 (when running)"
echo ""
echo "To start the application:"
echo "  cd services && encore run"
echo ""
