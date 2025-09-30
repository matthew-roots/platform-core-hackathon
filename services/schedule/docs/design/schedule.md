# Request for Comment / Technical Design Document (TDD) – Schedule Service

## 0 · Meta

| Field         | Value                       |
| ------------- | --------------------------- |
| Component     | Schedule Service            |
| Author(s)     | Igor Mesterovic             |
| Approver      | [name]                      |
| Created       | 2025-08-21                  |
| Updated       | 2025-09-17                  |
| Status        | **Implemented** ✅          |
| Related Epics | E-001 (Platform Automation) |
| Docs / PRs    | `/services/schedule/`       |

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
// Note: These interfaces are defined in /services/temporal/dto/
// and imported by the schedule service for type safety

interface ScheduleOptions {
  spec: ScheduleSpec; // When to run (intervals, cron, calendar)
  action: ScheduleAction; // What to execute (args only, type/queue from env)
  policies?: SchedulePolicies; // Retry, overlap, catchup policies
  memo?: Record<string, any>; // User-defined metadata
  searchAttributes?: Record<string, any>; // Temporal search attributes
}
```

#### 4.2.3 API Schemas

```typescript
// Note: Core interfaces are defined in /services/temporal/dto/ 
// The schedule service imports and uses these types for type safety

// Core schedule creation request
export interface CreateScheduleDto {
  flowId: string; // Reference to flow being scheduled (with UUID validation)
  isActive?: boolean; // Whether schedule should be active immediately
  temporalName?: string; // Optional custom temporal schedule name
  configuration: ScheduleOptions; // Complete schedule configuration
}

// Schedule specification (when to run) - defined in temporal service
export interface ScheduleSpec {
  intervals?: Array<{
    every: string; // "30s", "5m", "1h", "1d"
    offset?: string; // Offset from interval start
  }>;
  cronExpressions?: string[]; // Standard cron expressions
  calendars?: CalendarSpec[]; // Complex calendar-based scheduling
  skip?: SkipSpec[]; // Skip certain executions
  startAt?: string; // ISO timestamp
  endAt?: string; // ISO timestamp
  jitter?: string; // Random delay
  timezone?: string; // IANA timezone
}

// What to execute (environment-driven) - defined in temporal service
export interface ScheduleAction {
  args?: any[]; // workflowType and taskQueue are environment-driven
}

// Schedule management operations
export interface UpdateScheduleDto {
  id: string; // Schedule ID (with UUID validation)
  flowId?: string; // Optional flow ID update (with UUID validation)
  isActive?: boolean; // Optional active state update
  configuration?: ScheduleOptions; // Optional configuration update
}

export interface ScheduleResponseDto {
  id: string;
  organizationId: string;
  flowId?: string;
  isActive: boolean;
  temporalName?: string;
  configuration: ScheduleOptions; // Complete schedule configuration
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date;
  updatedBy?: string;
  temporal?: TemporalScheduleDetails; // Optional temporal runtime details
}
```

### 4.3 Schedule Configuration Options

#### 4.3.1 Core Configuration Fields

##### Schedule Spec (`spec`)

Defines **when** the schedule should execute:

- **`cronExpressions`**: Array of cron expressions (e.g., `["0 9 * * MON-FRI"]`)
- **`intervals`**: Array of interval-based schedules (e.g., `[{every: "30m", offset: "5m"}]`)
- **`calendars`**: Array of calendar-based schedules with specific dates/times
- **`startAt`**: ISO string for schedule start time
- **`endAt`**: ISO string for schedule end time
- **`jitter`**: Random delay to add/subtract from scheduled time (e.g., `"5m"`)
- **`timezone`**: Timezone for schedule execution (e.g., `"America/New_York"`)

##### Schedule Action (`action`)

Defines **what** should be executed:

- **`workflowType`**: Name of workflow to execute (defaults to `DSLWorkflowType` secret)
- **`taskQueue`**: Temporal task queue (defaults to `DSLTaskQueue` secret)
- **`args`**: Array of arguments to pass to the workflow

##### Schedule Policies (`policies`)

Defines **how** the schedule behaves:

- **`overlap`**: How to handle overlapping executions
- **`catchupWindow`**: Time window for catching up missed executions
- **`pauseOnFailure`**: Whether to pause schedule on workflow failure

##### Schedule State (`state`)

Defines **initial state** and **execution limits**:

- **`remainingActions`**: Maximum number of executions (e.g., `10` for limited campaigns, `undefined` for unlimited)
- **`paused`**: Whether to start the schedule in paused state
- **`note`**: Descriptive note about the schedule state or purpose
- **`triggerImmediately`**: Execute once immediately when schedule is created

#### 4.3.2 Overlap Policy Options

Controls what happens when a new scheduled execution would start while a previous one is still running:

| Policy            | Behavior                                   | Use Case                                        |
| ----------------- | ------------------------------------------ | ----------------------------------------------- |
| `SKIP`            | Skip new execution if previous is running  | Data processing that shouldn't run concurrently |
| `BUFFER_ONE`      | Queue one execution, skip further ones     | Ensure at most one execution is queued          |
| `BUFFER_ALL`      | Queue all executions                       | All executions must eventually run              |
| `CANCEL_OTHER`    | Cancel running execution, start new one    | Always run latest version                       |
| `TERMINATE_OTHER` | Terminate running execution, start new one | Forcefully ensure latest execution              |
| `ALLOW_ALL`       | Allow unlimited concurrent executions      | Independent parallel processing                 |

#### 4.3.3 Advanced Configuration Options

##### Memo Fields (`memo`) - Optional

**Purpose**: User-defined metadata for business context and organization

**Type**: `Record<string, any>`

**Examples**:

```json
{
  "department": "finance",
  "owner": "john.doe@company.com",
  "project": "quarterly-reports",
  "costCenter": "CC-1234",
  "businessCriticality": "high"
}
```

**Use Cases**:

- Department/team ownership tracking
- Cost center allocation
- Business context for auditing
- Custom application metadata

##### Search Attributes (`searchAttributes`) - Optional

**Purpose**: Temporal-specific indexed fields for querying and filtering workflow executions

**Type**: `Record<string, string | number | boolean>`

**Setup Required**: Custom search attributes must be created in Temporal before use:

```bash
temporal operator search-attribute create --name department --type Keyword
temporal operator search-attribute create --name priority --type Int
```

**Built-in Generic Fields** (available immediately):

- `CustomKeywordField`: Exact string matches
- `CustomIntField`: Numeric values
- `CustomBoolField`: Boolean values
- `CustomStringField`: Text search (tokenized)
- `CustomDatetimeField`: Date/time values

**Examples**:

```json
{
  "environment": "production",
  "priority": 3,
  "isUrgent": true,
  "organizationId": "organization-123"
}
```

**Querying Examples**:

```bash
# Find all production schedules
temporal workflow list --query 'environment = "production"'

# Find high-priority schedules
temporal workflow list --query 'priority >= 3'

# Find schedules by organization
temporal workflow list --query 'organizationId = "organization-123"'
```

#### 4.3.4 Policy Details

##### Catchup Window (`catchupWindow`)

**Purpose**: Defines how far back in time the schedule should catch up on missed executions

**Format**: Duration string (e.g., `"1h"`, `"30m"`, `"PT2H30M"`)

**Examples**:

- `"1h"`: Catch up on executions missed in the last hour
- `"24h"`: Catch up on executions missed in the last day
- `"0s"`: No catchup, skip missed executions

**Use Cases**:

- **Data processing**: `"6h"` - catch up on recent data
- **Notifications**: `"1h"` - don't spam with old notifications
- **Reports**: `"24h"` - ensure daily reports are generated

##### Pause on Failure (`pauseOnFailure`)

**Purpose**: Whether to automatically pause the schedule if a workflow execution fails

**Type**: `boolean`

**Behavior**:

- `true`: Schedule pauses on first workflow failure, requires manual intervention
- `false` (default): Schedule continues despite workflow failures

**Use Cases**:

- **Critical processes**: `true` - stop on errors to prevent data corruption
- **Best-effort processes**: `false` - continue trying despite occasional failures

#### 4.3.4 Practical Configuration Examples

##### Unlimited Recurring Schedule (Default)

```json
{
  "spec": {
    "cronExpressions": ["0 9 * * MON-FRI"],
    "timezone": "America/New_York"
  },
  "policies": {
    "overlap": "SKIP",
    "pauseOnFailure": false
  }
}
```

**Use Case**: Daily reports that run indefinitely

##### Limited Marketing Campaign

```json
{
  "spec": {
    "intervals": [{ "every": "2h" }],
    "timezone": "UTC"
  },
  "state": {
    "remainingActions": 12,
    "note": "24-hour marketing campaign - 12 emails total"
  },
  "policies": {
    "overlap": "SKIP",
    "pauseOnFailure": true
  },
  "memo": {
    "campaign_id": "summer_2025",
    "department": "marketing"
  }
}
```

**Use Case**: Limited email campaign that automatically stops after 12 sends

##### One-Time Data Migration

```json
{
  "spec": {
    "intervals": [{ "every": "1h" }]
  },
  "state": {
    "remainingActions": 1,
    "triggerImmediately": true,
    "note": "One-time data migration - execute immediately"
  },
  "policies": {
    "overlap": "SKIP",
    "pauseOnFailure": true
  }
}
```

**Use Case**: Execute once immediately, then stop (one-time task)

### 4.3.5 Environment Variables

| Variable           | Default               | Description                                                               |
| ------------------ | --------------------- | ------------------------------------------------------------------------- |
| `DSLWorkflowType`  | `DSLWorkflow`         | Temporal workflow type for scheduled executions                           |
| `DSLTaskQueue`     | `schedule-task-queue` | Temporal task queue for workflow workers                                  |
| `TemporalEndpoint` | `localhost:7233`      | Temporal server connection string                                         |
| Temporal Namespace | `default` (hardcoded) | Currently uses default namespace; will be organization-specific in future |

### 4.4 Failure Modes & Mitigations

| Failure                  | Detection               | Mitigation                             | Alert               |
| ------------------------ | ----------------------- | -------------------------------------- | ------------------- |
| Temporal Server Down     | Connection timeout      | Transaction rollback, retry logic      | Critical alert      |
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
  "scheduleId": "organization-123-daily-report",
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

| Option              | Pros                                  | Cons                          |
| ------------------- | ------------------------------------- | ----------------------------- |
| Schedule Django App | Separate app, already almost finished | Separated from whole monorepo |

## 6 · Rollout Plan

1. **Phase 1**: Core CRUD operations with transaction safety ✅ **COMPLETED**

   - Database schema implementation
   - Prisma transaction handling for all operations
   - Basic API endpoints (create, read, update, delete, pause, unpause)
   - Temporal integration with proper error handling

2. **Phase 2**: Enhanced features and monitoring ✅ **COMPLETED**

   - Schedule synchronization improvements
   - Enhanced API endpoints (`?includeTemporal=true`, `/sync`)
   - Comprehensive error handling and retry logic
   - Real-time execution monitoring and statistics

3. **Phase 3**: Production readiness and optimization (Future)
   - Performance monitoring and alerting
   - Advanced analytics and optimization recommendations
   - Multi-organization Temporal namespace support

## 7 · High-Level Milestones

| Milestone                 | Description                                            | Owner        | Status           | Completion Date |
| ------------------------- | ------------------------------------------------------ | ------------ | ---------------- | --------------- |
| M1 – Database Schema      | Design and implement schedule persistence layer        | Backend Team | ✅ **Completed** | 2025-09-01      |
| M2 – Dual Persistence API | Complete CRUD operations with database + Temporal sync | Backend Team | ✅ **Completed** | 2025-09-15      |

## 8 · Open Questions & Future Work

**Open Questions:**

- ~~Should we support custom retry policies per schedule?~~ → **Resolved**: Using Temporal's built-in retry policies
- Multi-organization namespace strategy for production deployments

**Future Work:**

- **Enhanced Testing**: Comprehensive test coverage for transaction scenarios and failure modes
- **Input Validation**: Advanced validation for schedule configurations and parameters
- **Advanced Analytics**: Schedule performance analytics and optimization recommendations
- **Internal Operations**: Internal operations, like daily emails will use Encore Schedules: <https://encore.dev/docs/ts/primitives/cron-jobs>
- **Production Configuration**: Environment-specific Temporal endpoints and TLS configuration

## 9 · Appendices

### A. Reference Documentation

- [Temporal Schedules Documentation](https://docs.temporal.io/schedules)
- [Encore.ts API Reference](https://encore.dev/docs/ts/primitives/cron-jobs)
