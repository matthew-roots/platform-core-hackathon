#!/bin/bash

# Script to dynamically get Encore app ID for MCP
# This works for both self-hosted and Encore Cloud setups

# Change to the app root directory
cd "services"

# Try to get the platform ID from encore.app first
if [ -f "encore.app" ]; then
    # Extract the ID from encore.app file (handles both linked and unlinked apps)
    APP_ID=$(cat encore.app | grep -o '"id"[[:space:]]*:[[:space:]]*"[^"]*"' | cut -d'"' -f4)
fi

# If no platform ID, get the local ID from manifest
if [ -z "$APP_ID" ] && [ -f ".encore/manifest.json" ]; then
    APP_ID=$(cat .encore/manifest.json | grep -o '"local_id"[[:space:]]*:[[:space:]]*"[^"]*"' | cut -d'"' -f4)
fi

# If still no ID, generate error
if [ -z "$APP_ID" ]; then
    echo "Error: Could not determine Encore app ID" >&2
    exit 1
fi

# Execute encore mcp run with the determined app ID
exec encore mcp run --app="$APP_ID" "$@"
