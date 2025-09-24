# Persistence Activities

This directory contains TypeScript-based Temporal activities for workflow execution persistence. These activities handle database operations for tracking workflow executions, storing entities, and managing artifacts.

## Structure

- `persistence.service.ts` - Core persistence service with database operations
- `activities.ts` - Temporal activities that wrap the persistence service
- `worker.ts` - Temporal worker to run the persistence activities
- `python_client.py` - Python convenience client for calling activities from workflows
- `package.json` - TypeScript dependencies
- `tsconfig.json` - TypeScript configuration
- `setup.md` - Detailed setup and usage instructions

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the worker:
   ```bash
   npm start
   ```

3. Use from Python workflows:
   ```python
   from persistence.python_client import persistence_client
   
   # In a workflow
   await persistence_client.record_flow_execution_start({
       "id": "flow-123",
       "tenantId": "tenant-456",
       "flowId": "my-flow",
       "status": "running"
   })
   ```

## Activities Provided

- **Lifecycle Tracking**: `recordFlowExecutionStart`, `recordFlowExecutionComplete`, `recordFlowExecutionError`, `recordStepExecution`
- **Entity Persistence**: `persistItems`, `persistDocuments`, `persistFields`, `persistNestedEntities`
- **Artifact Management**: `createArtifact`, `getArtifact`
- **Checkpoint Management**: `createCheckpoint`, `getLatestCheckpoint`
- **Batch Processing**: `processBatch`
- **Health Monitoring**: `healthCheck`, `cleanup`

See `setup.md` for detailed configuration and usage instructions.