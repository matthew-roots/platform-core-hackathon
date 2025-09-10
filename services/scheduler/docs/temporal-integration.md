# Temporal Integration Guide

This document explains how the scheduler service integrates with Temporal for actual schedule execution.

## Overview

The scheduler service now operates on two levels:

1. **Database Layer**: Stores schedule metadata, configuration, and state
2. **Temporal Layer**: Handles actual schedule execution and workflow orchestration

## Key Features

### Dual Storage

- Schedule definitions are stored in the database for persistence and querying
- Active schedules are automatically created/updated/deleted in Temporal
- Temporal schedules use the format: `schedule-{tenantId}-{scheduleId}`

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
    "cronExpressions": ["0 9 * * MON-FRI"],
    "timeZone": "America/New_York"
  },
  "action": {
    "workflowType": "ProcessDataWorkflow",
    "taskQueue": "data-processing-queue", 
    "args": ["daily-report"]
  },
  "policies": {
    "overlap": "skip",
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

- `GET /scheduler/schedules` - List schedules
- `POST /scheduler/schedules` - Create schedule (creates in both DB and Temporal)
- `GET /scheduler/schedules/:id` - Get schedule details
- `PUT /scheduler/schedules/:id` - Update schedule (updates both DB and Temporal)
- `DELETE /scheduler/schedules/:id` - Delete schedule (removes from both)

### Schedule Control

- `POST /scheduler/schedules/:id/pause` - Pause schedule (DB + Temporal)
- `POST /scheduler/schedules/:id/unpause` - Unpause schedule (DB + Temporal)
- `POST /scheduler/schedules/:id/trigger` - Manually trigger execution

### Temporal Integration

- `GET /scheduler/schedules/:id/temporal` - Get detailed Temporal schedule info
- `POST /scheduler/schedules/:id/sync` - Sync state between DB and Temporal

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
      timeZone: "America/New_York"
    },
    action: {
      workflowType: "GenerateReportWorkflow",
      taskQueue: "report-queue",
      args: ["daily", { format: "pdf" }]
    },
    policies: {
      overlap: "skip",
      pauseOnFailure: false
    }
  }
};

// This will create the schedule in both database and Temporal
const response = await fetch('/scheduler/schedules', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(schedule)
});
```

### Monitoring Schedule Status

```typescript
// Get database schedule info
const dbSchedule = await fetch('/scheduler/schedules/123').then(r => r.json());

// Get detailed Temporal execution info
const temporalInfo = await fetch('/scheduler/schedules/123/temporal').then(r => r.json());

// Check if DB and Temporal are in sync
const syncStatus = await fetch('/scheduler/schedules/123/sync', {
  method: 'POST'
}).then(r => r.json());
```

## Schedule Types Supported

### Cron Expressions

```json
{
  "spec": {
    "cronExpressions": ["0 9 * * MON-FRI"],
    "timeZone": "America/New_York"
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

1. Check if schedule is active: `GET /scheduler/schedules/:id`
2. Check Temporal schedule exists: `GET /scheduler/schedules/:id/temporal`
3. Sync state if needed: `POST /scheduler/schedules/:id/sync`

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

### Production Considerations

- Configure proper Temporal server endpoints
- Enable TLS for production
- Set up proper authentication
- Monitor schedule execution metrics
- Implement alerting for failed schedules
