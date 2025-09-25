#!/bin/bash
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to check if a process is running
check_process() {
    pgrep -f "$1" > /dev/null 2>&1
}

# Move to agent directory
cd /Users/peteraleksa/repos/platform-core/agent

# Step 1: Start Python Persistence Worker with workflow (runs PersistenceWorkflow and activities)
echo -e "\n${YELLOW}1. Starting Python Persistence Worker with workflow...${NC}"

uv run python3 -m domains.persistence.worker --start-workflow &
PYTHON_WORKER_PID=$!

# Wait a moment for it to start
sleep 2

if ps -p $PYTHON_WORKER_PID > /dev/null; then
    echo -e "${GREEN}✓ Python persistence worker started (PID: $PYTHON_WORKER_PID)${NC}"
else
    echo -e "${RED}✗ Python persistence worker failed to start${NC}"
    exit 1
fi

# Step 2: Start TypeScript Persistence Worker
# The persistence-activities queue is handled by the TypeScript worker that does actual DB operations
echo -e "\n${YELLOW}2. Starting TypeScript Persistence Worker...${NC}"

cd ./persistence

# Check if TypeScript environment is set up
if [ ! -f "worker.ts" ] || [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}TypeScript persistence worker not found or not set up${NC}"
    echo "  Ensure persistence/worker.ts and node_modules exist"
else
    # Copy schema from services if needed
    if [ ! -f "schema.prisma" ]; then
        echo "Copying schema from services..."
        cp /Users/peteraleksa/repos/platform-core/services/db/schema.prisma ./schema.prisma
        
        # Remove the dbml generator block
        sed -i.bak '/generator dbml {/,/^}/d' schema.prisma
        rm -f schema.prisma.bak
        
        # Generate Prisma client
        echo "Generating Prisma client..."
        if ! npx prisma generate; then
            echo -e "${RED}✗ Prisma client generation failed${NC}"
            echo -e "${RED}  Cannot start TypeScript worker without Prisma client${NC}"
            exit 1
        fi
    fi
    
    # Try to build if needed
    if [ -f "package.json" ] && [ ! -d "dist" ]; then
        echo "Building TypeScript code..."
        if ! npm run build; then
            echo -e "${RED}✗ TypeScript build failed${NC}"
            exit 1
        fi
    fi
    
    # Export database URL for persistence worker
    export DATABASE_URL="postgresql://2w9a6:shadow-d2ns6loa7g8no9e7ifqg@127.0.0.1:9500/core?sslmode=disable"
    
    # Start TypeScript worker
    if command -v tsx &> /dev/null; then
        DATABASE_URL="$DATABASE_URL" tsx worker.ts &
        TS_WORKER_PID=$!
    elif command -v npx &> /dev/null; then
        DATABASE_URL="$DATABASE_URL" npx tsx worker.ts &
        TS_WORKER_PID=$!
    else
        echo -e "${RED}✗ No TypeScript runner found (tsx or npx)${NC}"
        echo -e "${RED}  Install tsx: npm install -g tsx${NC}"
        exit 1
    fi
    
    if [ ! -z "$TS_WORKER_PID" ]; then
        sleep 3
        if ps -p $TS_WORKER_PID > /dev/null; then
            echo -e "${GREEN}✓ TypeScript persistence worker started (PID: $TS_WORKER_PID)${NC}"
            echo "  Handling persistence-activities queue"
        else
            echo -e "${RED}✗ TypeScript worker failed to start${NC}"
            exit 1
        fi
    fi
fi

# Summary
echo -e "\n${GREEN}========================================${NC}"
echo -e "${GREEN}Persistence System Started Successfully!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Workers running:"
if [ ! -z "$PYTHON_WORKER_PID" ]; then
    echo "  - Python Persistence Worker (PID: $PYTHON_WORKER_PID)"
    echo "    • Workflow: persistence-workflow"
    echo "    • Task Queue: persistence-queue"
fi
if [ ! -z "$TS_WORKER_PID" ]; then
    echo "  - TypeScript Persistence Worker (PID: $TS_WORKER_PID)"
    echo "    • Task Queue: persistence-activities"
fi

echo ""
echo "The persistence workflow 'persistence-workflow' is now running."
echo "Your application workflows can send signals to it for persistence."
echo ""
echo "To stop all workers, run:"
echo "  kill $PYTHON_WORKER_PID $TS_WORKER_PID"
echo ""
echo "Press Ctrl+C to stop all workers..."

# Wait for Ctrl+C
trap "echo 'Stopping workers...'; kill $PYTHON_WORKER_PID $TS_WORKER_PID 2>/dev/null; exit" INT
wait