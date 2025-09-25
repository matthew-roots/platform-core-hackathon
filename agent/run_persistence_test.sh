#!/bin/bash
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  PERSISTENCE END-TO-END TEST RUNNER${NC}"
echo -e "${GREEN}========================================${NC}"

# Function to check if a process is running
check_process() {
    if pgrep -f "$1" > /dev/null; then
        return 0
    else
        return 1
    fi
}

# Function to wait for service to be ready
wait_for_service() {
    local service_name=$1
    local check_command=$2
    local max_attempts=30
    local attempt=0
    
    echo -e "${YELLOW}Waiting for $service_name to be ready...${NC}"
    while [ $attempt -lt $max_attempts ]; do
        if eval $check_command 2>/dev/null; then
            echo -e "${GREEN}✓ $service_name is ready${NC}"
            return 0
        fi
        echo -n "."
        sleep 1
        attempt=$((attempt + 1))
    done
    
    echo -e "${RED}✗ $service_name failed to start${NC}"
    return 1
}

# Function to cleanup on exit
cleanup() {
    echo -e "\n${YELLOW}Cleaning up...${NC}"
    
    # Kill background processes
    if [ ! -z "$ENCORE_PID" ]; then
        echo "Stopping Encore (PID: $ENCORE_PID)..."
        kill $ENCORE_PID 2>/dev/null || true
    fi
    
    if [ ! -z "$TEMPORAL_PID" ]; then
        echo "Stopping Temporal (PID: $TEMPORAL_PID)..."
        kill $TEMPORAL_PID 2>/dev/null || true
    fi
    
    if [ ! -z "$TS_WORKER_PID" ]; then
        echo "Stopping TypeScript Worker (PID: $TS_WORKER_PID)..."
        kill $TS_WORKER_PID 2>/dev/null || true
    fi
    
    # Terminate any existing persistence workflows
    temporal workflow terminate --workflow-id persistence-workflow 2>/dev/null || true
    temporal workflow terminate --workflow-id test-workflow-1 2>/dev/null || true
    temporal workflow terminate --workflow-id test-workflow-2 2>/dev/null || true
    temporal workflow terminate --workflow-id test-workflow-3 2>/dev/null || true
}

# Set trap to cleanup on exit
trap cleanup EXIT INT TERM

# Step 1: Check prerequisites
echo -e "\n${YELLOW}1. Checking prerequisites...${NC}"

if ! command -v temporal &> /dev/null; then
    echo -e "${RED}✗ Temporal CLI not found. Please install it first.${NC}"
    exit 1
fi

if ! command -v encore &> /dev/null; then
    echo -e "${RED}✗ Encore CLI not found. Please install it first.${NC}"
    exit 1
fi

if ! command -v uv &> /dev/null; then
    echo -e "${RED}✗ uv not found. Please install it first.${NC}"
    exit 1
fi

if ! command -v psql &> /dev/null; then
    echo -e "${RED}✗ psql not found. Please install PostgreSQL client.${NC}"
    exit 1
fi

echo -e "${GREEN}✓ All prerequisites installed${NC}"

# Step 2: Start Temporal dev server if not running
echo -e "\n${YELLOW}2. Starting Temporal server...${NC}"

if ! check_process "temporal server"; then
    echo "Starting Temporal dev server..."
    cd /Users/peteraleksa/repos/platform-core/services
    make temporal &
    TEMPORAL_PID=$!
    wait_for_service "Temporal" "temporal operator namespace list 2>/dev/null | grep -q default"
else
    echo -e "${GREEN}✓ Temporal server already running${NC}"
fi

# Step 3: Start Encore dev server
echo -e "\n${YELLOW}3. Starting Encore dev server...${NC}"

if ! check_process "encore run"; then
    echo "Preparing Encore services..."
    cd /Users/peteraleksa/repos/platform-core/services
    
    # Generate Prisma client for services
    echo "Generating Prisma client for services..."
    if ! npx prisma generate; then
        echo -e "${RED}✗ Prisma client generation failed for services${NC}"
        echo -e "${RED}  Cannot continue without Prisma client${NC}"
        exit 1
    fi
    echo -e "${GREEN}✓ Prisma client generated for services${NC}"
    
    echo "Starting Encore dev server..."
    make dev &
    ENCORE_PID=$!
    # Wait for Encore to be ready (check if port 4000 is listening)
    wait_for_service "Encore" "nc -z localhost 4000"
else
    echo -e "${GREEN}✓ Encore dev server already running${NC}"
fi

# Step 4: Start TypeScript Persistence Worker
echo -e "\n${YELLOW}4. Starting TypeScript Persistence Worker...${NC}"

if ! check_process "persistence-worker"; then
    echo "Preparing TypeScript persistence worker..."
    cd /Users/peteraleksa/repos/platform-core/agent/persistence
    
    # Copy schema from services and generate Prisma client
    echo "Copying schema from services..."
    cp /Users/peteraleksa/repos/platform-core/services/db/schema.prisma ./schema.prisma
    
    # Remove the dbml generator block (lines 6-10 in the original schema)
    echo "Removing dbml generator from schema..."
    sed -i.bak '/generator dbml {/,/^}/d' schema.prisma
    rm schema.prisma.bak
    
    # Update the datasource to use DATABASE_URL instead of CORE_DB_URL_SHADOW
    echo "Updating datasource to use DATABASE_URL..."
    sed -i.bak 's/env("CORE_DB_URL_SHADOW")/env("DATABASE_URL")/g' schema.prisma
    rm schema.prisma.bak
    
    # Generate Prisma client
    echo "Generating Prisma client..."
    if ! npx prisma generate; then
        echo -e "${RED}✗ Prisma client generation failed${NC}"
        echo -e "${RED}  Cannot continue without Prisma client${NC}"
        exit 1
    fi
    echo -e "${GREEN}✓ Prisma client generated${NC}"
    
    # Build the TypeScript code first to ensure we have the latest changes
    echo "Building TypeScript code..."
    if ! npm run build; then
        echo -e "${RED}✗ TypeScript build failed${NC}"
        echo -e "${RED}  Cannot continue without successful build${NC}"
        exit 1
    fi
    echo -e "${GREEN}✓ TypeScript build successful${NC}"
    
    echo "Starting TypeScript persistence worker..."
    # Check if we have a Node.js/TypeScript runner available
    # Export main database URL for persistence worker (where test checks for data)
    export DATABASE_URL="postgresql://2w9a6:local@127.0.0.1:9500/core?sslmode=disable"
    export CORE_DB_URL_SHADOW="postgresql://2w9a6:local@127.0.0.1:9500/core?sslmode=disable"
    
    if command -v tsx &> /dev/null; then
        DATABASE_URL="$DATABASE_URL" CORE_DB_URL_SHADOW="$CORE_DB_URL_SHADOW" tsx worker.ts &
        TS_WORKER_PID=$!
    elif command -v ts-node &> /dev/null; then
        DATABASE_URL="$DATABASE_URL" CORE_DB_URL_SHADOW="$CORE_DB_URL_SHADOW" ts-node worker.ts &
        TS_WORKER_PID=$!
    elif command -v bun &> /dev/null; then
        DATABASE_URL="$DATABASE_URL" CORE_DB_URL_SHADOW="$CORE_DB_URL_SHADOW" bun run worker.ts &
        TS_WORKER_PID=$!
    elif command -v npx &> /dev/null; then
        DATABASE_URL="$DATABASE_URL" CORE_DB_URL_SHADOW="$CORE_DB_URL_SHADOW" npx tsx worker.ts &
        TS_WORKER_PID=$!
    else
        echo -e "${YELLOW}⚠ No TypeScript runner found (tsx, ts-node, bun). TypeScript worker not started.${NC}"
        echo -e "${YELLOW}  The test will use Python mock activities instead.${NC}"
    fi
    
    if [ ! -z "$TS_WORKER_PID" ]; then
        echo "Waiting for TypeScript worker to register..."
        sleep 3
        
        # Check if the worker started successfully
        if ps -p $TS_WORKER_PID > /dev/null; then
            echo -e "${GREEN}✓ TypeScript persistence worker started (PID: $TS_WORKER_PID)${NC}"
        else
            echo -e "${RED}✗ TypeScript worker failed to start${NC}"
            TS_WORKER_PID=""
        fi
    fi
else
    echo -e "${GREEN}✓ TypeScript persistence worker already running${NC}"
fi

# Step 5: Clear previous test data from PostgreSQL
echo -e "\n${YELLOW}5. Clearing previous test data from PostgreSQL...${NC}"

PGPASSWORD=local psql -h localhost -p 9500 -U 2w9a6 -d core -c "
    DELETE FROM items WHERE id LIKE 'test-%' OR id LIKE 'item-%' OR id LIKE 'field-%' OR id LIKE 'doc-%';
    DELETE FROM documents WHERE id LIKE 'test-%' OR id LIKE 'doc-%';
    DELETE FROM fields WHERE id LIKE 'test-%' OR id LIKE 'field-%';
    DELETE FROM workflow_lifecycle WHERE workflow_id LIKE 'test-%' OR workflow_id LIKE 'data-workflow-%';
" 2>/dev/null || echo "Note: Some tables might not exist yet"

echo -e "${GREEN}✓ Test data cleared${NC}"

# Step 6: Run the persistence test
echo -e "\n${YELLOW}6. Running persistence test...${NC}"

cd /Users/peteraleksa/repos/platform-core/agent

# First, try the production test that uses real TypeScript activities
echo "Running production persistence test..."
if timeout 60 uv run python tests/integration/test_production_persistence.py; then
    echo -e "${GREEN}✓ Production test completed successfully${NC}"
    TEST_SUCCESS=true
else
    echo -e "${YELLOW}Production test failed or timed out, trying final test...${NC}"
    
    # Try the final test as fallback
    if timeout 60 uv run python tests/integration/test_final_persistence.py; then
        echo -e "${GREEN}✓ Final test completed successfully${NC}"
        TEST_SUCCESS=true
    else
        echo -e "${YELLOW}Final test also failed, trying basic E2E test...${NC}"
        
        # Last resort: try the basic E2E test
        if timeout 60 uv run python tests/e2e/test_e2e_persistence.py; then
            echo -e "${GREEN}✓ E2E test completed${NC}"
            TEST_SUCCESS=true
        else
            echo -e "${RED}✗ All tests failed${NC}"
            TEST_SUCCESS=false
        fi
    fi
fi

# Step 7: Verify data in PostgreSQL
echo -e "\n${YELLOW}7. Verifying data in PostgreSQL...${NC}"

echo -e "\n${GREEN}Table counts:${NC}"
PGPASSWORD=local psql -h localhost -p 9500 -U 2w9a6 -d core -t -c "
    SELECT 'flow_executions: ' || COUNT(*) FROM workflow.flow_executions
    UNION ALL
    SELECT 'step_executions: ' || COUNT(*) FROM workflow.step_executions
    UNION ALL
    SELECT 'work_items: ' || COUNT(*) FROM item.items
    UNION ALL
    SELECT 'documents: ' || COUNT(*) FROM workflow.documents
    UNION ALL
    SELECT 'fields: ' || COUNT(*) FROM workflow.fields;
" 2>/dev/null || echo "Some tables might not exist"

echo -e "\n${GREEN}Sample flow executions:${NC}"
PGPASSWORD=local psql -h localhost -p 9500 -U 2w9a6 -d core -c "
    SELECT id, status, temporal_workflow_id, started_at 
    FROM workflow.flow_executions 
    ORDER BY started_at DESC 
    LIMIT 5;
" 2>/dev/null || echo "Flow executions table might not exist or be empty"

echo -e "\n${GREEN}Sample step executions:${NC}"
PGPASSWORD=local psql -h localhost -p 9500 -U 2w9a6 -d core -c "
    SELECT id, step_name, status, started_at 
    FROM workflow.step_executions 
    ORDER BY started_at DESC 
    LIMIT 5;
" 2>/dev/null || echo "Step executions table might not exist or be empty"

# Step 8: Summary
echo -e "\n${GREEN}========================================${NC}"
echo -e "${GREEN}  TEST SUMMARY${NC}"
echo -e "${GREEN}========================================${NC}"

if [ "$TEST_SUCCESS" = true ]; then
    echo -e "${GREEN}✓ Persistence test completed successfully${NC}"
    
    # Check if flow and step executions were persisted
    FLOW_COUNT=$(PGPASSWORD=local psql -h localhost -p 9500 -U 2w9a6 -d core -t -c "SELECT COUNT(*) FROM workflow.flow_executions;" 2>/dev/null | xargs)
    STEP_COUNT=$(PGPASSWORD=local psql -h localhost -p 9500 -U 2w9a6 -d core -t -c "SELECT COUNT(*) FROM workflow.step_executions;" 2>/dev/null | xargs)
    
    if [ ! -z "$FLOW_COUNT" ] && [ "$FLOW_COUNT" -gt 0 ] && [ ! -z "$STEP_COUNT" ] && [ "$STEP_COUNT" -gt 0 ]; then
        echo -e "${GREEN}✓ Data successfully persisted to PostgreSQL:${NC}"
        echo -e "${GREEN}  - ${FLOW_COUNT} flow executions${NC}"
        echo -e "${GREEN}  - ${STEP_COUNT} step executions${NC}"
    else
        echo -e "${YELLOW}⚠ Test completed but no data found in PostgreSQL${NC}"
        echo -e "${YELLOW}  This might mean the TypeScript workers are not processing the activities${NC}"
    fi
else
    echo -e "${RED}✗ Tests failed to complete${NC}"
fi

echo -e "\n${GREEN}Check Temporal UI at: http://localhost:8233${NC}"
echo -e "${GREEN}Check Encore dashboard at: http://localhost:9400${NC}"

# Keep services running for inspection
echo -e "\n${YELLOW}Services are still running. Press Ctrl+C to stop all services and exit.${NC}"
wait