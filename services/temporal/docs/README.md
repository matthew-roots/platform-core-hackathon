# Temporal Service

## Overview

Centralized Temporal.io service providing client connections and operations for services requiring Temporal SDK functionality.

## Architecture

This service provides centralized Temporal operations:

- **Temporal Service** (`/services/temporal/`) - Temporal client management, workflow orchestration, distributed task execution
- **Consumer Services** (e.g., `/services/schedule/`) - Business logic, database operations, API endpoints

The temporal service acts as the orchestration layer while other services handle their domain-specific concerns.

## Service Structure

```text
services/temporal/
├── encore.service.ts       # Service definition
├── temporal.routes.ts      # API routes (/temporal/health)
├── temporal.controller.ts  # Controllers for endpoints
├── temporal.interfaces.ts  # TypeScript interfaces
├── client.ts              # Temporal client management
├── schedule-operations.ts  # Schedule-specific operations
├── schedule-service.ts     # Schedule business logic
```

## Core Features

### Health Check Endpoint

```http
GET /temporal/health
```

Returns temporal server connectivity status:

```json
{
  "status": "healthy" | "unhealthy", 
  "message": "Temporal service is healthy and connected"
}
```

### Client Management

```typescript
// Core client functions
getTemporalClient()      # Get/create temporal client
isClientHealthy()        # Check client connectivity
getSystemInfo()          # Get temporal server info
closeTemporalClient()    # Clean shutdown
```

### Current Operations

**Schedule Operations** (for schedule service integration):

```typescript
// Schedule lifecycle management
createTemporalSchedule(scheduleId, configuration)
updateTemporalSchedule(scheduleId, configuration)  
deleteTemporalSchedule(scheduleId)

// Schedule control
pauseTemporalSchedule(scheduleId, note?)
unpauseTemporalSchedule(scheduleId, note?)
triggerTemporalSchedule(scheduleId)

// Schedule monitoring  
getTemporalScheduleDetails(scheduleId)
```

## Usage in Other Services

### Import Operations Modules

```typescript
import { TemporalScheduleService } from "../temporal/schedule-service";

// Use schedule operations
await TemporalScheduleService.createSchedule(orgId, scheduleId, config);
```

### Import Client Functions

```typescript
import { getTemporalClient } from "../temporal/client";

// Use temporal client directly for custom workflows
const client = await getTemporalClient();
```

## Configuration

The service uses these environment secrets:

- `TemporalHost` - Temporal server address (required for production)
- `DSLWorkflowType` - Workflow type for DSL execution  
- `DSLTaskQueue` - Task queue for workflow execution

## Development

### Future Extensibility

The service architecture is designed for easy expansion:

```text
services/temporal/
├── schedule-operations.ts    # ✅ Schedule management (current)
└── workflow-operations.ts    # 🔄 Custom workflow execution (future)
```

## Integration Examples

**Current Integration:**

- **Schedule Service**: Uses temporal service for schedule execution and management (see `/services/schedule/docs/temporal-integration.md`)
