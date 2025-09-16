# Schedule Examples

This document provides comprehensive examples of different schedule types supported by the schedule service, including working configurations with DSL workflow integration.

## Table of Contents

1. [Interval Schedules](#1-interval-schedules)
2. [Calendar Schedules](#2-calendar-schedules)
3. [Cron Schedules](#3-cron-schedules)
4. [Limited Execution Schedules](#4-limited-execution-schedules)
5. [DSL Workflow Integration](#5-dsl-workflow-integration)
6. [Testing](#6-testing)

## 1. Interval Schedules

Interval schedules run at regular time intervals.

### 1.1 Simple 20-Second Interval (Correct API Format)

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440000",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [
        {
          "every": "20s"
        }
      ]
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Interval schedule executed every 20 seconds"
                      ],
                      "result": "start_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "every_20s"
            }
          }
        }
      ]
    },
    "policies": {
      "overlap": "SKIP",
      "catchupWindow": "60s",
      "pauseOnFailure": false
    },
    "memo": {
      "description": "DSL workflow running every 20s",
      "schedule_type": "dsl_interval"
    }
  }
}
```

### 1.2 Hourly Interval

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440001",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [
        {
          "every": "1h"
        }
      ]
    },
    "action": {
      "args": ["hourly-check"]
    },
    "policies": {
      "overlap": "SKIP"
    }
  }
}
```

## 2. Calendar Schedules

Calendar schedules run at specific times based on calendar specifications.

### 2.1 Business Hours Schedule (Correct API Format)

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440002",
  "isActive": true,
  "configuration": {
    "spec": {
      "calendars": [
        {
          "comment": "Every 30 minutes during business hours on weekdays",
          "dayOfWeek": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
          "hour": [9, 10, 11, 12, 13, 14, 15, 16, 17],
          "minute": [0, 30],
          "second": [0]
        }
      ],
      "timezone": "America/New_York"
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Business hours task started"
                      ],
                      "result": "start_result"
                    }
                  },
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity2",
                      "arguments": [
                        "Processing: {{start_result}}"
                      ],
                      "result": "process_result"
                    }
                  },
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity3",
                      "arguments": [
                        "Final step: {{process_result}}"
                      ],
                      "result": "final_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "business_hours"
            }
          }
        }
      ]
    },
    "policies": {
      "overlap": "SKIP",
      "catchupWindow": "1h",
      "pauseOnFailure": false
    },
    "memo": {
      "description": "DSL workflow for business hours",
      "schedule_type": "dsl_calendar"
    }
  }
}
```

### 2.2 Daily at Specific Time

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440004",
  "isActive": true,
  "configuration": {
    "spec": {
      "calendars": [
        {
          "comment": "Daily at 9:00 AM EST",
          "hour": [9],
          "minute": [0],
          "second": [0]
        }
      ],
      "timezone": "America/New_York"
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Generating morning report"
                      ],
                      "result": "report_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "daily_morning"
            }
          }
        }
      ]
    }
  }
}
```

### 2.2 Weekly on Multiple Days

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440005",
  "isActive": true,
  "configuration": {
    "spec": {
      "calendars": [
        {
          "comment": "Mondays and Fridays at 2:30 PM",
          "dayOfWeek": ["MONDAY", "FRIDAY"],
          "hour": [14],
          "minute": [30],
          "second": [0]
        }
      ],
      "timezone": "UTC"
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Running weekly check"
                      ],
                      "result": "weekly_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "weekly_check"
            }
          }
        }
      ]
    }
  }
}
```

## 3. Cron Schedules

Cron schedules use traditional cron expressions for flexible scheduling.

### 3.1 Weekday Mornings

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440007",
  "isActive": true,
  "configuration": {
    "spec": {
      "cronExpressions": ["30 9 * * 1"],
      "timezone": "America/New_York"
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Starting daily morning routine"
                      ],
                      "result": "morning_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "daily_morning_cron"
            }
          }
        }
      ]
    }
  }
}
```

## 4. Limited Execution Schedules

Schedules can be configured to run only a specific number of times using `remainingActions`.

### 4.1 One-Time Execution

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440008",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [{"every": "1h"}],
      "timezone": "UTC"
    },
    "state": {
      "remainingActions": 1,
      "note": "One-time data migration",
      "triggerImmediately": true
    },
    "memo": {
      "description": "Execute once immediately and stop",
      "purpose": "data_migration"
    }
  }
}
```

### 4.2 Limited Campaign (Email Blast)

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440009",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [{"every": "2h"}],
      "timezone": "America/New_York"
    },
    "state": {
      "remainingActions": 10,
      "note": "Marketing campaign - 10 email blasts over 20 hours"
    },
    "policies": {
      "overlap": "SKIP",
      "pauseOnFailure": true
    },
    "memo": {
      "description": "Limited email campaign",
      "campaign_id": "summer_2025",
      "max_sends": 10
    }
  }
}
```

### 4.3 Testing Schedule

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440010",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [{"every": "30s"}],
      "timezone": "UTC"
    },
    "state": {
      "remainingActions": 5,
      "note": "Test schedule - limited to 5 runs for safety"
    },
    "memo": {
      "description": "Development testing schedule",
      "environment": "dev"
    }
  }
}
```

**Key Points:**

- When `remainingActions` reaches 0, the schedule stops automatically
- You can still manually trigger executions even after the limit is reached
- Set to `undefined` or omit for unlimited executions (default behavior)
- Useful for campaigns, testing, one-time tasks, and batch processing

## 5. DSL Workflow Integration

The schedule service integrates with DSL (Domain Specific Language) workflows that allow you to define complex business logic using a declarative syntax. The DSL structure is passed in the `args` array without specifying a `workflowType`.

### DSL Structure Format

The DSL follows this structure:

- `dsl.root`: The main workflow definition
- `dsl.root.type`: Can be "sequence", "parallel", or "activity"
- `dsl.root.sequence.activities`: Array of activities for sequence type
- `dsl.root.parallel.branches`: Array of branches for parallel type (not "activities")
- `dsl.variables`: Workflow variables and metadata
- Activity types include "activity", "sequence", and "parallel"
- Activities can reference results from previous activities using `{{variable_name}}` syntax

**Important:**

- Activity names must match those registered on the worker. Available activities are: `activity1`, `activity2`, `activity3`, `activity4`, `activity5`, `activity6`, `http_request`.
- Parallel structures use `"branches"` not `"activities"`
- Sequence structures use `"activities"`

### 5.1 Basic DSL Workflow

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440009",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [{"every": "10s"}]
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Starting scheduled task"
                      ],
                      "result": "start_result"
                    }
                  },
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity2",
                      "arguments": [
                        "Step 1: Processing data"
                      ],
                      "result": "process_result"
                    }
                  },
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity3",
                      "arguments": [
                        "Step 2: Completing task"
                      ],
                      "result": "complete_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "basic_dsl"
            }
          }
        }
      ]
    }
  }
}
```

### 5.2 Complex DSL with Parallel Activities

```json
{
  "flowId": "550e8400-e29b-41d4-a716-446655440010",
  "isActive": true,
  "configuration": {
    "spec": {
      "intervals": [{"every": "10s"}]
    },
    "action": {
      "args": [
        {
          "dsl": {
            "root": {
              "type": "sequence",
              "sequence": {
                "activities": [
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity1",
                      "arguments": [
                        "Weekly Monday workflow starting"
                      ],
                      "result": "start_result"
                    }
                  },
                  {
                    "type": "parallel",
                    "parallel": {
                      "branches": [
                        {
                          "type": "sequence",
                          "sequence": {
                            "activities": [
                              {
                                "type": "activity",
                                "activity": {
                                  "name": "activity2",
                                  "arguments": [
                                    "Parallel task 1"
                                  ],
                                  "result": "task1_result"
                                }
                              }
                            ]
                          }
                        },
                        {
                          "type": "sequence",
                          "sequence": {
                            "activities": [
                              {
                                "type": "activity",
                                "activity": {
                                  "name": "activity3",
                                  "arguments": [
                                    "Parallel task 2"
                                  ],
                                  "result": "task2_result"
                                }
                              }
                            ]
                          }
                        }
                      ]
                    }
                  },
                  {
                    "type": "activity",
                    "activity": {
                      "name": "activity4",
                      "arguments": [
                        "Weekly workflow completed"
                      ],
                      "result": "complete_result"
                    }
                  }
                ]
              }
            },
            "variables": {
              "workflow_type": "complex_monday"
            }
          }
        }
      ]
    }
  }
}
```

## 6. Testing

### 6.1 Testing via API

Use the main schedule API endpoints to create and manage schedules:

```bash
# Create a schedule
curl -X POST http://localhost:4000/schedule \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_API_KEY" \
  -d '{
    "flowId": "550e8400-e29b-41d4-a716-446655440000",
    "isActive": true,
    "configuration": {
      "spec": {
        "intervals": [{"every": "30s"}]
      },
      "action": {
        "args": [
          {
            "dsl": {
              "root": {
                "type": "sequence",
                "sequence": {
                  "activities": [
                    {
                      "type": "activity",
                      "activity": {
                        "name": "activity1",
                        "arguments": [
                          "Test execution"
                        ],
                        "result": "test_result"
                      }
                    }
                  ]
                }
              },
              "variables": {
                "workflow_type": "test"
              }
            }
          }
        ]
      }
    }
  }'

# List schedules
curl -X GET http://localhost:4000/schedule \
  -H "X-API-Key: YOUR_API_KEY"

# Get specific schedule
curl -X GET http://localhost:4000/schedule/SCHEDULE_ID \
  -H "X-API-Key: YOUR_API_KEY"

# Delete schedule
curl -X DELETE http://localhost:4000/schedule/SCHEDULE_ID \
  -H "X-API-Key: YOUR_API_KEY"
```

### 6.2 Available Endpoints

The schedule service provides these endpoints:

- `GET /schedule` - List all schedules
- `POST /schedule` - Create a new schedule  
- `GET /schedule/:id` - Get a specific schedule
- `PUT /schedule/:id` - Update a schedule
- `DELETE /schedule/:id` - Delete a schedule
- `POST /schedule/:id/pause` - Pause a schedule
- `POST /schedule/:id/unpause` - Unpause a schedule
- `POST /schedule/:id/sync` - Sync schedule state with Temporal

All endpoints require authentication with an API key.

## Important Notes

### Day of Week Format

- **Always use string day names**: `"MONDAY"`, `"TUESDAY"`, etc.
- **Numbers are not supported**: Do not use `[1, 2, 3]` for days
- **Valid values**: `MONDAY`, `TUESDAY`, `WEDNESDAY`, `THURSDAY`, `FRIDAY`, `SATURDAY`, `SUNDAY`

### Overlap Policies

Overlap policies control what happens when a new scheduled execution would start while a previous one is still running:

#### Policy Types

| Policy | Behavior | Best For |
|--------|----------|----------|
| `SKIP` | Skip new execution if previous is running | Data processing that shouldn't run concurrently |
| `BUFFER_ONE` | Queue one execution, skip further ones | Ensure at most one execution is queued |
| `BUFFER_ALL` | Queue all executions to run sequentially | All executions must eventually run |
| `CANCEL_OTHER` | Cancel running execution, start new one | Always run latest version |
| `TERMINATE_OTHER` | Terminate running execution, start new one | Forcefully ensure latest execution |
| `ALLOW_ALL` | Allow unlimited concurrent executions | Independent parallel processing |

#### Examples with Scenarios

**SKIP Policy** - Data Processing:

```json
{
  "policies": {
    "overlap": "SKIP",
    "catchupWindow": "1h",
    "pauseOnFailure": false
  }
}
```

Use case: ETL jobs that shouldn't overlap

**BUFFER_ONE Policy** - Report Generation:

```json
{
  "policies": {
    "overlap": "BUFFER_ONE",
    "catchupWindow": "4h",
    "pauseOnFailure": true
  }
}
```

Use case: Critical reports that must run but shouldn't queue up

### Policy Configuration Details

#### Catchup Window (`catchupWindow`)

Defines how far back to catch up on missed executions:

- **`"0s"`**: No catchup, skip missed executions
- **`"1h"`**: Catch up on executions missed in the last hour
- **`"24h"`**: Catch up on executions missed in the last day
- **`"PT2H30M"`**: ISO 8601 duration format (2 hours 30 minutes)

#### Pause on Failure (`pauseOnFailure`)

Controls whether the schedule pauses when a workflow fails:

- **`true`**: Schedule pauses on first failure, requires manual intervention
- **`false`**: Schedule continues despite failures (default)

### Advanced Metadata Options

#### Memo Fields

User-defined metadata for business context:

```json
{
  "configuration": {
    "spec": { "cronExpressions": ["0 9 * * *"] },
    "action": { "args": ["daily-report"] },
    "memo": {
      "department": "finance",
      "owner": "john.doe@company.com",
      "project": "quarterly-reports",
      "costCenter": "CC-1234",
      "businessCriticality": "high",
      "description": "Daily financial summary report"
    }
  }
}
```

#### Search Attributes

Temporal-indexed fields for querying workflows:

**Important**: Custom search attributes must be created in Temporal before use:

```bash
temporal operator search-attribute create --name department --type Keyword
temporal operator search-attribute create --name priority --type Int
temporal operator search-attribute create --name environment --type Keyword
```

**Built-in Generic Search Attributes** (work immediately):

- `CustomKeywordField`: For exact string matches
- `CustomIntField`: For numeric values  
- `CustomBoolField`: For boolean values
- `CustomStringField`: For text search
- `CustomDatetimeField`: For date/time values

**Example with Custom Attributes**:

```json
{
  "configuration": {
    "spec": { "cronExpressions": ["0 */6 * * *"] },
    "action": { "args": ["data-sync"] },
    "searchAttributes": {
      "environment": "production",
      "priority": 3,
      "isUrgent": false,
      "tenantId": "tenant-123",
      "region": "us-east-1"
    }
  }
}
```

**Example with Generic Attributes** (works immediately):

```json
{
  "configuration": {
    "spec": { "cronExpressions": ["0 2 * * *"] },
    "action": { "args": ["backup"] },
    "searchAttributes": {
      "CustomKeywordField": ["production"],
      "CustomIntField": [1],
      "CustomBoolField": [true]
    }
  }
}
```

**Querying Schedules by Search Attributes**:

```bash
# Find all production schedules
temporal workflow list --query 'environment = "production"'

# Find high-priority schedules  
temporal workflow list --query 'priority >= 3'

# Find schedules by tenant
temporal workflow list --query 'tenantId = "tenant-123"'

# Complex queries
temporal workflow list --query 'environment = "production" AND priority >= 2'
```

### Time Formats

- **Intervals**: Use duration strings like `"30s"`, `"5m"`, `"1h"`, `"24h"`
- **Offsets**: Use same duration format for interval offsets
- **Catchup Window**: Time window for catching up missed executions

### Timezone Support

- Use standard timezone identifiers: `"America/New_York"`, `"UTC"`, `"Europe/London"`
- Defaults to UTC if not specified
- Important for calendar schedules to ensure correct execution times

### Excluded Dates (Skip Dates)

Exclude specific dates from schedule execution using the `skip` field. This is useful for holidays, maintenance windows, or other blackout periods.

#### Skip Specific Time (Exact Match)

To skip a specific scheduled execution time:

```json
{
  "configuration": {
    "spec": {
      "cronExpressions": ["0 9 * * MON-FRI"],
      "timezone": "America/New_York",
      "skip": [
        {
          "month": ["SEPTEMBER"],
          "dayOfMonth": [17],
          "hour": [9],
          "minute": [0],
          "second": [0],
          "comment": "Skip 9 AM execution on September 17th"
        }
      ]
    }
  }
}
```

#### Skip Entire Day (All Times)

To skip **all possible times** on a specific day, you must specify all hours, minutes, and seconds:

```json
{
  "configuration": {
    "spec": {
      "cronExpressions": ["0 9 * * MON-FRI"],
      "timezone": "America/New_York",
      "skip": [
        {
          "month": ["DECEMBER"],
          "dayOfMonth": [25],
          "hour": [
            0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
            16, 17, 18, 19, 20, 21, 22, 23
          ],
          "minute": [
            0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
            16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
            30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43,
            44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57,
            58, 59
          ],
          "second": [
            0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
            16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
            30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43,
            44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57,
            58, 59
          ],
          "comment": "Christmas Day - skip entire day"
        }
      ]
    }
  }
}
```

#### Recurring Holidays (No Year)

For holidays that repeat every year, omit the `year` field:

```json
{
  "skip": [
    {
      "month": ["JANUARY"],
      "dayOfMonth": [1],
      "hour": [9],
      "minute": [0],
      "second": [0],
      "comment": "New Year's Day - every year"
    },
    {
      "month": ["JULY"],
      "dayOfMonth": [4],
      "hour": [9],
      "minute": [0],
      "second": [0],
      "comment": "Independence Day - every year"
    }
  ]
}
```

#### One-Time Exclusions (With Year)

For specific dates that should only be excluded once, include the `year` field:

```json
{
  "skip": [
    {
      "month": ["SEPTEMBER"],
      "dayOfMonth": [17],
      "year": [2025],
      "hour": [9],
      "minute": [0],
      "second": [0],
      "comment": "Company retreat - September 17, 2025 only"
    }
  ]
}
```

**Skip Date Examples:**

- **US Holidays**: Skip major US holidays in business schedules
- **Maintenance Windows**: Skip during planned system maintenance  
- **Custom Blackouts**: Skip during company-specific events

**Skip Fields:**

- `hour`, `minute`, `second`: Time-based exclusions (numbers 0-23, 0-59, 0-59)
- `dayOfWeek`: Day names ("SUNDAY", "MONDAY", "TUESDAY", etc.)
- `dayOfMonth`: Day numbers (1-31)
- `month`: Month names ("JANUARY", "FEBRUARY", "MARCH", etc.)
- `year`: Specific years (optional - omit for recurring exclusions)
- `comment`: Description of the exclusion

**Important Notes:**

- **Exact Matching**: All specified fields must match for a time to be skipped
- **Specific Time**: Include hour, minute, and second that match your cron expression for precise exclusion
- **Entire Day**: To skip all times on a day, specify all possible hours (0-23), minutes (0-59), and seconds (0-59)
- **Recurring vs One-Time**: Omit `year` for annual holidays, include `year` for specific one-time exclusions

### Getting Schedule Details with Temporal State

```bash
# Get basic schedule information
curl -H "X-API-Key: YOUR_API_KEY" \
  "http://localhost:4000/schedule/01994d58-bc0b-71b8-9e5a-53b00e88a40d"

# Get schedule with Temporal runtime state included
curl -H "X-API-Key: YOUR_API_KEY" \
  "http://localhost:4000/schedule/01994d58-bc0b-71b8-9e5a-53b00e88a40d?includeTemporal=true"
```

The enhanced response includes:

- Database metadata (id, tenantId, createdAt, etc.)
- Original configuration as stored
- **Temporal runtime state** (when `includeTemporal=true`):
  - Current paused/active state
  - Runtime policies and specs
  - Workflow execution details
  - Temporal schedule ID

### Authentication

- All API calls require valid authentication
- Use `X-API-Key: YOUR_API_KEY` header
- API keys are managed through the api-key service

This documentation provides working examples that have been tested with the current schedule implementation. The DSL workflow integration allows for complex business logic execution within scheduled tasks.
