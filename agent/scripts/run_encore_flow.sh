#!/bin/bash

# Run this script from the root directory

set -e

export $(grep -v '^#' .env | xargs)

FLOW_ID="47234011-cacc-43f1-731e-786f82818197"

curl --location "http://localhost:4000/flow/$FLOW_ID/run" \
--header "X-API-Key: $ENCORE_API_KEY" \
--header 'Content-Type: application/json' \
--data '{}'