# Request for Comment / Technical Design Document (TDD) – Schedule Service

## 0 · Meta

| Field | Value |
|-------|-------|
| Component | Schedule Service |
| Author(s) | Igor Mesterovic |
| Approver | [name] |
| Created | 2025-08-21 |
| Status | Implemented |
| Related Epics | E-001 (Platform Automation) |
| Docs / PRs | `/services/schedule/` |

## 1 · Purpose

The Schedule Service provides a robust, enterprise-grade scheduling system for the Roots Platform, enabling:

- **External API Scheduling**: Platform UI can create, manage, and monitor scheduled workflows through REST APIs
- **Workflow Orchestration**: Integration with Temporal for reliable, distributed workflow execution with proper error handling and observability
- **Internal Operations**: Automated execution of recurring platform tasks (daily emails, cleanup jobs, reports) using Encore's built-in scheduling

This solves the critical need for reliable automation across the platform, supporting both user-initiated scheduled tasks and internal operational requirements.

## 2 · Goals

- Provide reliable cron expressions, intervals, and complex calendar-based scheduling capabilities
- Support timezone-aware scheduling across global deployments
- Enable holiday-aware scheduling with configurable calendar exclusions
- Scale horizontally to handle thousands of concurrent schedules
- Provide real-time monitoring and alerting for failed executions

### 2.1 Non-Goals / Out of Scope

## 3 · High-Level Overview

The Schedule Service acts as the central orchestration hub for time-based automation in the Roots Platform. It exposes REST APIs for external schedule management while internally leveraging Temporal's robust scheduling engine. The component bridges the gap between user-friendly APIs and enterprise-grade workflow execution, providing a unified interface for both UI-driven and system-driven scheduling needs.

Key architectural decisions:

- **Dual persistence model**: Platform database storage for UI/management + Temporal for execution reliability
- **Transaction safety**: All operations use Prisma transactions to ensure database/Temporal consistency
- **JSON configuration storage**: Flexible schema-less approach mirroring Temporal's internal architecture
- **Environment-driven security**: Workflow types and task queues configured via secrets, preventing API-based security bypasses
- **Disaster recovery capability**: Schedule restoration from platform database if Temporal becomes unavailable

## 4 · Detailed Design

### 4.1 Sequence Diagram

```mermaid
sequenceDiagram
    participant UI as Platform UI
    participant API as Schedule API
    participant DB as Platform Database
    participant Temporal as Temporal Server
    participant Worker as Workflow Worker
    participant Secrets as Encore Secrets
    
    UI->>API: createSchedule()
    API->>Secrets: DSLWorkflowType()
    Secrets-->>API: "DSLWorkflow"
    API->>Secrets: DSLTaskQueue()
    Secrets-->>API: "schedule-task-queue"
    API->>DB: BEGIN TRANSACTION
    API->>DB: INSERT INTO schedule
    DB-->>API: schedule record created
    API->>Temporal: schedule.create()
    Temporal-->>API: scheduleId
    API->>DB: COMMIT TRANSACTION
    API-->>UI: { scheduleId, status }
    
    Note over Temporal: Schedule triggers at configured time
    Temporal->>Worker: startWorkflow()
    Worker->>Worker: execute workflow logic
    Worker-->>Temporal: workflow completed
    
    UI->>API: getSchedule(scheduleId)
    API->>DB: SELECT FROM schedule
    DB-->>API: schedule configuration
    API->>Temporal: schedule.describe()
    Temporal-->>API: execution state
    API-->>UI: { spec, action, state, info }
```

### 4.2 Data Model / API Schemas

#### 4.2.1 Database Schema

```sql
-- Platform database table for schedule persistence
CREATE TABLE schedule (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flow_id UUID NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    configuration JSONB NOT NULL, -- Complete schedule spec + action + policies
    temporal_name VARCHAR(255) UNIQUE, -- Temporal schedule ID for cross-reference
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID NOT NULL, -- User/system that created the schedule
    
    INDEX idx_schedule_flow_id (flow_id),
    INDEX idx_schedule_active (is_active),
    INDEX idx_schedule_temporal_name (temporal_name)
);
```

#### 4.2.2 JSON Configuration Schema

The `configuration` JSONB field stores the complete schedule definition:

```typescript
interface ScheduleConfiguration {
  spec: ScheduleSpec;           // When to run (intervals, cron, calendar)
  action: ScheduleAction;       // What to execute (args only, type/queue from env)
  policies?: SchedulePolicies;  // Retry, overlap, catchup policies
  memo?: Record<string, any>;   // User-defined metadata
  searchAttributes?: Record<string, any>; // Temporal search attributes
}
```

#### 4.2.3 API Schemas

```typescript
// Core schedule creation request
export interface CreateScheduleRequest {
  scheduleId: string;
  flowId: string;              // Reference to flow being scheduled
  spec: ScheduleSpec;
  action: ScheduleAction;
  policies?: SchedulePolicies;
  memo?: Record<string, any>;
  searchAttributes?: Record<string, any>;
}

// Schedule specification (when to run)
export interface ScheduleSpec {
  intervals?: Array<{
    every: string;        // "30s", "5m", "1h", "1d"
    offset?: string;      // Offset from interval start
  }>;
  cronExpressions?: string[];     // Standard cron expressions
  calendars?: CalendarSpec[];     // Complex calendar-based scheduling
  skip?: SkipSpec[];             // Skip certain executions
  startAt?: string;              // ISO timestamp
  endAt?: string;                // ISO timestamp
  jitter?: string;               // Random delay
  timezone?: string;             // IANA timezone
}

// What to execute (environment-driven)
export interface ScheduleAction {
  args?: any[];  // workflowType and taskQueue are environment-driven
}

// Schedule management operations
export interface UpdateScheduleRequest {
  scheduleId: string;
  spec?: Partial<ScheduleSpec>;
  policies?: Partial<SchedulePolicies>;
  memo?: Record<string, any>;
}

export interface ScheduleDetailsResponse {
  scheduleId: string;
  flowId: string;
  isActive: boolean;
  spec: ScheduleSpec;
  action: ScheduleAction;
  policies: SchedulePolicies;
  memo: Record<string, any>;
  info: ScheduleInfo;           // From Temporal (execution history, next runs)
  state: ScheduleState;         // From Temporal (current state)
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  temporalName?: string;        // Temporal schedule ID
}
```

### 4.3 Configuration & Env Vars

| Variable | Default | Description |
|----------|---------|-------------|
| `DSLWorkflowType` | `DSLWorkflow` | Temporal workflow type for scheduled executions |
| `DSLTaskQueue` | `schedule-task-queue` | Temporal task queue for workflow workers |
| `TemporalEndpoint` | `localhost:7233` | Temporal server connection string |
| Temporal Namespace | `default` (hardcoded) | Currently uses default namespace; will be tenant-specific in future |

### 4.4 Failure Modes & Mitigations

| Failure | Detection | Mitigation | Alert |
|---------|-----------|------------|-------|
| Temporal Server Down | Connection timeout | Transaction rollback, retry logic | Critical alert |
| Database Connection Lost | Prisma connection error | Transaction rollback, connection retry | High priority alert |

### 4.5 Security & Compliance

**Secrets Handling:**

- All workflow configuration via Encore secrets (`DSLWorkflowType`, `DSLTaskQueue`)
- No API-based override capability to prevent security bypasses
- Environment-specific configuration through Encore Cloud dashboard

**Data Persistence Security:**

- Schedule configurations stored in encrypted JSONB fields
- Flow-based access control ensures proper isolation
- Configuration JSON validation to prevent malicious payloads

**Access Control:**

- API endpoints require valid authentication tokens
- Schedule operations restricted to schedule creators
- Admin operations require elevated permissions
- Database access logging for audit compliance

### 4.6 Observability & Metrics

**Logging Format:**

```json
{
  "level": "info",
  "message": "schedule created successfully",
  "scheduleId": "tenant-123-daily-report",
  "workflowType": "DSLWorkflow",
  "taskQueue": "schedule-task-queue",
  "trace_id": "abc123def456",
  "span_id": "xyz789",
  "timestamp": "2025-08-21T14:30:00Z"
}
```

**Key Metrics:**

- `schedule_api_requests_total` (counter) - Total API requests by endpoint
- `schedule_schedules_active` (gauge) - Number of active schedules in database
- `schedule_workflow_executions_total` (counter) - Workflow execution counts by status
- `schedule_api_response_duration_seconds` (histogram) - API response times

## 5 · Alternatives Considered

| Option | Pros | Cons |
|--------|------|------|
| Schedule Django App | Separate app, already almost finished | Separated from whole monorepo |

## 6 · Rollout Plan

1. **Phase 1**: Core CRUD operations with transaction safety ✅ **COMPLETED**
   - Database schema implementation
   - Prisma transaction handling for all operations
   - Basic API endpoints (create, read, update, delete, pause, unpause)
   - Temporal integration with proper error handling

2. **Phase 2**: Enhanced features and monitoring (In Progress)
   - Schedule synchronization improvements
   - Comprehensive error handling and retry logic
   - Performance monitoring and alerting

## 7 · High-Level Milestones

| Milestone | Description | Owner | Status | Target Date |
|-----------|-------------|-------|--------|-------------|
| M1 – Database Schema | Design and implement schedule persistence layer | Backend Team | Planned | 2025-09-01 |
| M2 – Dual Persistence API | Complete CRUD operations with database + Temporal sync | Backend Team | Planned | 2025-09-15 |

## 8 · Open Questions & Future Work

**Open Questions:**

- Should we support custom retry policies per schedule?

**Future Work:**

- **Enhanced Testing**: Comprehensive test coverage for transaction scenarios and failure modes
- **Input Validation**: Advanced validation for schedule configurations and parameters  
- **Advanced Analytics**: Schedule performance analytics and optimization recommendations
- **Internal Operations**: Internal operations, like daily emails will use Encore Schedules: <https://encore.dev/docs/ts/primitives/cron-jobs>

## 9 · Appendices

### A. Reference Documentation

- [Temporal Schedules Documentation](https://docs.temporal.io/schedules)
- [Encore.ts API Reference](https://encore.dev/docs/ts/primitives/cron-jobs)
