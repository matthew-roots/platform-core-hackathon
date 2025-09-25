# Temporal Integration Guide

This document explains how the schedule service integrates with the centralized Temporal service for schedule execution.

## Architecture Overview

The platform uses a clean separation of concerns between database operations and temporal orchestration:

1. **Schedule Service** (`/services/schedule/`) - Database operations, business logic, REST API endpoints
2. **Temporal Service** (`/services/temporal/`) - Temporal client management, schedule orchestration, workflow execution

**Architecture**: All Temporal-related DTOs (`ScheduleOptions`, `ScheduleSpec`, `ScheduleAction`, etc.) are defined in the temporal service (`/services/temporal/dto/`) and imported by the schedule service. This ensures proper architectural boundaries where the temporal service owns all Temporal SDK-related types.

## Integration Pattern

```text
┌─────────────────────┐    ┌─────────────────────┐    ┌─────────────────────┐
│   REST API Client   │───▶│  Schedule Service   │───▶│  Temporal Service   │
│                     │    │  (Database Layer)   │    │ (Orchestration)     │
└─────────────────────┘    └─────────────────────┘    └─────────────────────┘
                                     │                          │
                                     ▼                          ▼
                            ┌─────────────────────┐    ┌─────────────────────┐
                            │    PostgreSQL       │    │   Temporal Server   │
                            │    (Schedules)      │    │   (Executions)      │
                            └─────────────────────┘    └─────────────────────┘
```

## Key Integration Points

### Service Imports

The schedule service imports temporal functionality and types:

```typescript
import { TemporalScheduleService } from "../temporal/schedule-service";
import type { ScheduleOptions } from "../temporal/dto/schedule-options.dto";
import type { TemporalScheduleDetails } from "../temporal/dto/schedule-details.dto";
```

### Schedule ID Generation

Temporal schedules use a standardized naming convention:

```typescript
// Format: schedule-{organizationId}-{scheduleId}  
const temporalScheduleId = TemporalScheduleService.generateTemporalScheduleId(
  organizationId, 
  scheduleId
);
```

## Key Features

### Dual Storage

- Schedule definitions are stored in the database for persistence and querying
- Active schedules are automatically created/updated/deleted in Temporal
- Temporal schedules use the format: `schedule-{organizationId}-{scheduleId}`

### Automatic Synchronization

- When a schedule is created and `isActive: true`, it's automatically created in Temporal
- When a schedule is updated, changes are propagated to Temporal
- When a schedule is paused/unpaused, the Temporal schedule is paused/unpaused
- When a schedule is deleted, it's removed from both database and Temporal

### Error Handling

- Database operations always succeed even if Temporal operations fail
- Temporal failures are logged but don't prevent database operations
- Manual sync endpoints are available for reconciliation

## Schedule Configuration Format

The `configuration` field in the database contains the full Temporal schedule specification:

```json
{
  "spec": {
    "intervals": [{ "every": "4h" }],
    "timezone": "America/New_York"
  },
  "action": {
    "workflowType": "ProcessDataWorkflow",
    "taskQueue": "data-processing-queue",
    "args": ["daily-report"]
  },
  "policies": {
    "overlap": "SKIP",
    "pauseOnFailure": false
  },
  "memo": {
    "department": "finance",
    "owner": "john.doe"
  },
  "searchAttributes": {
    "environment": "production",
    "priority": 1
  }
}
```

## API Endpoints

### Standard CRUD Operations

- `GET /schedule` - List schedules
- `POST /schedule` - Create schedule (creates in both DB and Temporal)
- `GET /schedule/:id` - Get schedule details
- `PUT /schedule/:id` - Update schedule (updates both DB and Temporal)
- `DELETE /schedule/:id` - Delete schedule (removes from both)

### Schedule Control

- `POST /schedule/:id/pause` - Pause schedule (DB + Temporal)
- `POST /schedule/:id/unpause` - Unpause schedule (DB + Temporal)
- `POST /schedule/:id/trigger` - Manually trigger execution

### Enhanced Schedule Retrieval

- `GET /schedule/:id` - Get schedule details (database only)
- `GET /schedule/:id?includeTemporal=true` - Get schedule with comprehensive Temporal runtime state including:
  - Next upcoming execution times (similar to Temporal UI)
  - Recent execution history with scheduled vs actual times
  - Execution statistics (total runs, skipped, missed)
  - Complete schedule specification and policies
  - Current state and configuration
- `POST /schedule/:id/sync` - Sync state between DB and Temporal

## Example Usage

### Creating a Schedule

```typescript
const schedule = {
  flowId: "my-workflow-flow",
  isActive: true,
  temporalName: "daily-report-schedule",
  configuration: {
    spec: {
      cronExpressions: ["0 9 * * MON-FRI"],
      timezone: "America/New_York",
    },
    action: {
      workflowType: "GenerateReportWorkflow",
      taskQueue: "report-queue",
      args: ["daily", { format: "pdf" }],
    },
    policies: {
      overlap: "SKIP",
      pauseOnFailure: false,
    },
  },
};

// This will create the schedule in both database and Temporal
const response = await fetch("/schedule", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(schedule),
});
```

### Monitoring Schedule Status

```typescript
// Get basic schedule info
const dbSchedule = await fetch('/schedule/123').then(r => r.json());

// Get schedule with Temporal runtime state
const fullSchedule = await fetch('/schedule/123?includeTemporal=true').then(r => r.json());

// Access temporal details
console.log('Is paused in Temporal:', fullSchedule.data.temporal?.state.paused);
console.log('Temporal schedule ID:', fullSchedule.data.temporal?.scheduleId);

// Sync state if needed
const syncStatus = await fetch('/schedule/123/sync', {
```

## Schedule Types Supported

### Cron Expressions

```json
{
  "spec": {
    "cronExpressions": ["0 9 * * MON-FRI"],
    "timezone": "America/New_York"
  }
}
```

### Interval-based

```json
{
  "spec": {
    "intervals": [
      {
        "every": "30m",
        "offset": "5m"
      }
    ]
  }
}
```

### Calendar-based

```json
{
  "spec": {
    "calendars": [
      {
        "hour": [9, 13, 17],
        "dayOfWeek": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
        "comment": "Business hours only"
      }
    ]
  }
}
```

## Troubleshooting

### Schedule Not Executing

1. Check if schedule is active: `GET /schedule/:id`
2. Check Temporal schedule state: `GET /schedule/:id?includeTemporal=true`
3. Sync state if needed: `POST /schedule/:id/sync`

### Temporal Connection Issues

- Check Temporal server is running on `localhost:7233`
- Check network connectivity
- Review logs for connection errors

### State Mismatch

- Use the sync endpoint to reconcile differences
- Check logs for error messages during operations
- Manually pause/unpause to force state alignment

## Development Notes

### Environment Setup

- Temporal server must be running on `localhost:7233`
- Default namespace is `default`
- No TLS is used in development

### Testing

- Use the test endpoints to verify connectivity
- Monitor logs for Temporal operation success/failure
- Use Temporal Web UI for visual schedule monitoring

## Complete Configuration Reference

### Schedule Configuration Fields

#### Core Fields

| Field              | Type                                      | Required | Description                                                   |
| ------------------ | ----------------------------------------- | -------- | ------------------------------------------------------------- |
| `spec`             | `ScheduleSpec` (from temporal service)   | Yes      | When to execute the schedule                                  |
| `action`           | `ScheduleAction` (from temporal service) | No       | What workflow to execute (uses defaults if omitted)           |
| `policies`         | `SchedulePolicies` (from temporal service) | No     | How the schedule behaves (overlap, catchup, failure handling) |
| `memo`             | `Record<string, any>`                     | No       | User-defined metadata for business context                    |
| `searchAttributes` | `Record<string, string\|number\|boolean>` | No       | Temporal-indexed fields for querying                          |

#### Schedule Spec Options

| Field             | Type                                 | Description                 | Example                          |
| ----------------- | ------------------------------------ | --------------------------- | -------------------------------- |
| `cronExpressions` | `string[]`                           | Cron expressions for timing | `["0 9 * * MON-FRI"]`            |
| `intervals`       | `{every: string, offset?: string}[]` | Interval-based timing       | `[{every: "30m", offset: "5m"}]` |
| `calendars`       | `CalendarSpec[]`                     | Calendar-based timing       | See calendar examples            |
| `startAt`         | `string`                             | ISO start time              | `"2024-01-01T00:00:00Z"`         |
| `endAt`           | `string`                             | ISO end time                | `"2024-12-31T23:59:59Z"`         |
| `jitter`          | `string`                             | Random delay                | `"5m"`                           |
| `timezone`        | `string`                             | Timezone                    | `"America/New_York"`             |

#### Schedule Policies Detailed

| Field            | Type            | Default  | Description                                   |
| ---------------- | --------------- | -------- | --------------------------------------------- |
| `overlap`        | `OverlapPolicy` | `"SKIP"` | How to handle overlapping executions          |
| `catchupWindow`  | `string`        | No limit | How far back to catch up missed executions    |
| `pauseOnFailure` | `boolean`       | `false`  | Whether to pause schedule on workflow failure |

##### Overlap Policy Behaviors

| Policy            | Behavior                               | Use Case                               |
| ----------------- | -------------------------------------- | -------------------------------------- |
| `SKIP`            | Skip new execution if previous running | Data processing that shouldn't overlap |
| `BUFFER_ONE`      | Queue one execution, skip others       | Ensure at most one queued              |
| `BUFFER_ALL`      | Queue all executions sequentially      | All executions must run                |
| `CANCEL_OTHER`    | Cancel running, start new              | Always run latest                      |
| `TERMINATE_OTHER` | Terminate running, start new           | Force latest execution                 |
| `ALLOW_ALL`       | Allow unlimited concurrent             | Independent parallel processing        |

### Advanced Configuration Examples

#### Business Context with Memo

```json
{
  "configuration": {
    "spec": {
      "cronExpressions": ["0 9 * * MON-FRI"],
      "timezone": "America/New_York"
    },
    "action": {
      "args": ["daily-financial-report"]
    },
    "policies": {
      "overlap": "SKIP",
      "catchupWindow": "2h",
      "pauseOnFailure": true
    },
    "memo": {
      "department": "finance",
      "owner": "john.doe@company.com",
      "project": "quarterly-reporting",
      "costCenter": "CC-FIN-001",
      "businessCriticality": "high",
      "description": "Daily financial summary for executive dashboard",
      "approvedBy": "jane.smith@company.com",
      "version": "2.1"
    }
  }
}
```

#### Search Attributes for Querying

**Setup Required** - Create custom search attributes first:

```bash
temporal operator search-attribute create --name department --type Keyword
temporal operator search-attribute create --name priority --type Int
temporal operator search-attribute create --name environment --type Keyword
temporal operator search-attribute create --name organizationId --type Keyword
```

**Custom Attributes** (require setup):

```bash
temporal operator search-attribute create --name department --type Keyword
temporal operator search-attribute create --name priority --type Int
```

**Schedule with Custom Search Attributes**:

```json
{
  "configuration": {
    "spec": {
      "intervals": [{ "every": "6h" }]
    },
    "action": {
      "args": ["data-sync", "customer-data"]
    },
    "searchAttributes": {
      "department": "engineering",
      "priority": 3,
      "environment": "production",
      "organizationId": "organization-abc-123",
      "region": "us-east-1",
      "isUrgent": false
    }
  }
}
```

**Alternative - Using Built-in Generic Attributes** (works immediately):

```json
{
  "configuration": {
    "spec": {
      "cronExpressions": ["0 2 * * *"]
    },
    "searchAttributes": {
      "CustomKeywordField": ["production"],
      "CustomIntField": [1],
      "CustomBoolField": [true]
    }
  }
}
```

#### Querying Schedules by Search Attributes

```bash
# Find all finance department schedules
temporal workflow list --query 'department = "finance"'

# Find high-priority production schedules
temporal workflow list --query 'environment = "production" AND priority >= 3'

# Find schedules for specific organization
temporal workflow list --query 'organizationId = "organization-abc-123"'

# Find urgent schedules that are currently running
temporal workflow list --query 'isUrgent = true AND ExecutionStatus = "Running"'
```

#### Complex Catchup and Failure Handling

```json
{
  "configuration": {
    "spec": {
      "cronExpressions": ["0 */4 * * *"]
    },
    "action": {
      "args": ["critical-health-check"]
    },
    "policies": {
      "overlap": "CANCEL_OTHER",
      "catchupWindow": "1h",
      "pauseOnFailure": true
    },
    "memo": {
      "alertLevel": "critical",
      "oncallTeam": "platform-engineering"
    },
    "searchAttributes": {
      "CustomKeywordField": ["health-check"],
      "CustomIntField": [5],
      "CustomBoolField": [true]
    }
  }
}
```

### Production Considerations

- Configure proper Temporal server endpoints
- Enable TLS for production
- Set up proper authentication
- Monitor schedule execution metrics
- Implement alerting for failed schedules

## Implementation Architecture

### Components Overview

The Temporal integration consists of several key components:

#### 1. Temporal Client (`temporal/client.ts`)

- **Purpose**: Manages connection to Temporal server
- **Features**:
  - Singleton client pattern
  - Connection to localhost:7233 (configurable)
  - Proper connection cleanup

#### 2. Temporal Operations (`temporal/operations.ts`)

- **Purpose**: Core Temporal schedule operations
- **Features**:
  - Create/Update/Delete schedules in Temporal
  - Pause/Unpause schedule execution
  - Trigger immediate execution
  - Get detailed schedule information
  - Handle overlap policies and advanced configurations

#### 3. Temporal Service Layer (`temporal/service.ts`)

- **Purpose**: High-level integration between database and Temporal
- **Features**:
  - Generate consistent Temporal schedule IDs
  - Error handling and logging
  - State synchronization between DB and Temporal
  - Health checking and reconciliation

#### 4. Enhanced Main Service (`schedule.service.ts`)

- **Features**:
  - Automatic Temporal schedule creation when DB schedule is created
  - Bidirectional state synchronization (pause/unpause)
  - Graceful error handling (DB operations succeed even if Temporal fails)
  - Smart update logic (create/update/pause based on state changes)

### Operational Monitoring Features

- **Pause/Unpause**: Control schedule execution without deletion
- **Manual triggering**: Immediate execution outside normal schedule
- **State monitoring**: Real-time status and execution history
- **Next execution times**: View upcoming scheduled runs (same as Temporal UI)
- **Execution statistics**: Track total runs, skipped executions, and missed windows
- **Recent history**: See last 10 executions with timing details
- **Health checks**: Verify DB and Temporal are in sync
