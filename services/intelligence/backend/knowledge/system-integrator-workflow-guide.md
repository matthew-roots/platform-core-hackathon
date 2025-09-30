# System Integrator Workflow Creation Guide

## Overview

This document serves as a comprehensive knowledge base for assisting System Integrators (SIs) in creating, managing, and deploying enterprise workflows. It captures patterns, best practices, and requirements from real-world SI user stories.

## Table of Contents

1. [Core Concepts](#core-concepts)
2. [Step Types Reference](#step-types-reference)
3. [Flow Organization Patterns](#flow-organization-patterns)
4. [Variable Management](#variable-management)
5. [Security & Governance](#security--governance)
6. [Integration Patterns](#integration-patterns)
7. [Debugging & Operations](#debugging--operations)
8. [Best Practices](#best-practices)
9. [Decision Trees](#decision-trees)

---

## Core Concepts

### System Integrator Workflow Requirements

System Integrators need to:

- Create flows from scratch with configurable triggers
- Add business logic through evaluate and conditional steps
- Group steps for modular design and reusability
- Handle exceptions gracefully with try-catch patterns
- Integrate with external systems via APIs
- Manage secrets and credentials securely
- Support multiple environments (dev/staging/prod)
- Debug flows with granular logging control

### Key Terminology

| Term | Definition | Example |
|------|------------|---------|
| **Flow** | Complete workflow definition | Main flow with trigger and processing steps |
| **Subflow** | Grouped steps for modular design | "Validate File" containing evaluation logic |
| **Agent** | Autonomous processing unit | Each agent has a default main flow |
| **Step** | Single processing step | HTTP Trigger, Evaluate Step, API Step |
| **Variable** | Data passed between steps | `input_file`, `file_extension` |
| **Environment** | Configuration context | dev, staging, prod |
| **Knowledge File** | Reference data CSV | US_States.csv with abbreviations |
| **Vault** | Secure secret storage | Organization credentials store |

---

## Step Types Reference

### Input/Trigger Steps

| Step Type | Purpose | Key Configuration | Outputs |
|-----------|---------|-------------------|---------|
| **HTTP Trigger** | Start flow via HTTP | Fields with type, required flag, variable mapping | Mapped variables (e.g., `input_file`, `input_metadata`) |
| **Event Trigger** | Start flow via events | Event source, filters | Event data as variables |
| **Schedule Trigger** | Time-based activation | Cron expression | Timestamp, schedule metadata |

### Processing Steps

| Step Type | Purpose | Key Configuration | Example Use Case |
|-----------|---------|-------------------|------------------|
| **Evaluate Step** | Extract/compute values | Expression, output variable | `{{input_file}}.get("extension")` → `file_extension` |
| **Logic Step (If)** | Conditional branching | If expression, True/False paths | `{{file_extension}} == '.pdf'` |
| **Code Step** | Custom Python logic | Input variables, code, outputs | Phone number normalization |
| **Document Extraction** | AI-powered extraction | System prompt, fields, test files | Extract policy numbers from PDFs |

### Data Management Steps

| Step Type | Purpose | Key Configuration | Notes |
|-----------|---------|-------------------|--------|
| **File Step** | Storage operations | Storage connection, path, overwrite flag | Writes files, returns metadata |
| **Work Item** | Queue management | Queue connection, items as JSON list | Each dict = 1 queue item |
| **Lookup Step** | Knowledge File queries | CSV source, lookup column, return fields | Reference data lookups |

### Integration Steps

| Step Type | Purpose | Key Configuration | Features |
|-----------|---------|-------------------|----------|
| **API Step** | External API calls | URL, method, headers, body | Variable interpolation |
| **Custom Integration** | Generated from OpenAPI | Action selection, field mapping | Auto-generated from Swagger |
| **Credential Step** | Secret injection | Vault, secret name | Runtime resolution only |

### Control Flow Steps

| Step Type | Purpose | When to Use |
|-----------|---------|-------------|
| **Try Block** | Exception handling | Wrap risky operations |
| **Exception Flow** | Error processing | Linked to Try blocks |
| **END Step** | Terminate flow | Mark completion points |

---

## Flow Organization Patterns

### Subflow Pattern

**Purpose**: Group related steps for reusability and clarity

```
Main Flow
├── HTTP Trigger
├── Validate File (Subflow)
│   ├── Evaluate Step (get extension)
│   └── Logic Step (check if PDF)
├── Process Document
└── Send Response
```

**Benefits**:

- Modular design
- Easier debugging (Step Into/Step Over)
- Reusable components
- Clear flow hierarchy

### Try-Catch Pattern

**Purpose**: Graceful error handling with exception flows

```
Try Block (red translucent)
├── Validate File
├── API Call
└── Write to Database
    ↓ (on error)
Exception Flow
├── Log Error
├── Send Alert (Slack)
└── END or Raise Error
```

**Key Features**:

- Visual indication (red block)
- Automatic error routing
- Multiple blocks can share exception flows
- Can bubble errors up or handle locally

### Parallel Processing Pattern

```
Split Step
├─→ Branch A (Process Type 1)
├─→ Branch B (Process Type 2)
└─→ Branch C (Process Type 3)
    ↓
Join Step (wait for all)
```

---

## Variable Management

### Variable Hierarchy & Precedence

1. **Run Overrides** (highest priority)
2. **Environment Variables** (selected environment)
3. **Global Variables** (workspace-wide)
4. **Step Defaults** (fallback)

### Environment Files Structure

```json
// Environment: dev
{
  "BASE_API_URL": "https://api.dev.example.com",
  "FEATURE_X_ENABLED": true,
  "CRM_BASE": "https://crm-dev.example.com",
  "DEFAULT_TIMEOUT_MS": 8000
}

// Environment: prod
{
  "BASE_API_URL": "https://api.example.com",
  "FEATURE_X_ENABLED": false,
  "CRM_BASE": "https://crm.example.com",
  "DEFAULT_TIMEOUT_MS": 5000
}
```

### Variable Reference Syntax

| Type | Syntax | Example | Resolution |
|------|--------|---------|------------|
| Environment | `{{VAR_NAME}}` | `{{BASE_API_URL}}` | From selected environment |
| Global | `{{GLOBAL.VAR_NAME}}` | `{{GLOBAL.DEFAULT_TIMEOUT}}` | From global variables |
| Secret | `{{secret 'name'}}` | `{{secret 'O365_Token'}}` | From vault at runtime |
| Flow Variable | `{{variable_name}}` | `{{input_file}}` | From upstream steps |

### Knowledge Files

**Purpose**: Manage reference data without code changes

```csv
Name,Abbreviation,Governor
California,CA,Gavin Newsom
Texas,TX,Greg Abbott
New York,NY,Kathy Hochul
```

**Features**:

- Version control with approval workflow
- Diff view for changes
- Automatic flow updates on approval
- Column-based lookups in steps

---

## Security & Governance

### Vault & Secret Management

```
Vault Structure
├── Organization Vault
│   ├── O365 Client Secret (expires: 2026-12-31)
│   ├── Database Password
│   └── API Keys
└── Project Vault
    └── Service Credentials
```

**Best Practices**:

- Never store secrets in environment files
- Use credential steps for runtime injection
- Set expiration dates
- Implement rotation policies
- Mask secrets in all logs

### Access Control Patterns

| Level | Controls | Use Case |
|-------|----------|----------|
| **Vault Access** | User/Group/Flow permissions | Who can read secrets |
| **Environment Lock** | Write protection on prod | Prevent accidental changes |
| **Knowledge File Approval** | Required for updates | Data governance |
| **Flow Permissions** | Edit/Run/View | Team collaboration |

### Approval Workflows

```
Knowledge File Update Flow:
1. Upload new version → Status: Draft
2. System generates diff view
3. Submit for approval → Status: Pending
4. Approver reviews diff
5. Approve/Reject → Status: Approved/Rejected
6. If approved → New version active
```

---

## Integration Patterns

### OpenAPI/Swagger Import

**Process**:

1. Navigate to Integrations (outside flow editor)
2. Upload OpenAPI/Swagger spec
3. System generates custom step type
4. Available in flow editor under "Custom Integrations"

**Generated Step Features**:

- One action per API endpoint
- Auto-mapped inputs/outputs from schema
- Built-in authentication configuration
- Request/response validation

### Custom Code Integration

```python
# Code Step Example: Phone Normalization
import re

def normalize_phone(record):
    """Normalize phone to +1-XXX-XXX-XXXX format"""
    phone = record.get("phone", "")
    digits = re.sub(r"\D", "", phone)
    
    if len(digits) == 10:
        formatted = f"+1-{digits[0:3]}-{digits[3:6]}-{digits[6:]}"
    elif len(digits) == 11 and digits.startswith("1"):
        formatted = f"+1-{digits[1:4]}-{digits[4:7]}-{digits[7:]}"
    else:
        formatted = phone  # Leave as-is
    
    record["phone"] = formatted
    return record

# Process input
output = normalize_phone(records)
```

**Constraints**:

- Python only
- Limited imports (security sandbox)
- Must assign to declared output variables

---

## Debugging & Operations

### Logging Configuration

**Per-Step Control**:

- Default: Logging ON for all steps
- Toggle per step or bulk selection
- Disabled steps still log critical errors

**Log Levels**:

| Level | Purpose | Example |
|-------|---------|---------|
| **DEBUG** | Verbose details | Variable values, iterations |
| **INFORMATION** | Normal flow | "Received file, size=2.4MB" |
| **WARNING** | Non-critical issues | "2/10 rows failed, retrying" |
| **ERROR** | Failures requiring attention | "401 Unauthorized" |

### Debug Console Features

```
Bottom Console Layout:
┌─────────────────────────────────────────────┐
│ ▼ Debug Console  [Show Logs ✓] [Clear] [⏸]  │
├─────────────────────────────────────────────┤
│ Time      Level  Step        Message         │
│ 14:07:12  INFO   Trigger     Received file  │
│ 14:07:13  WARN   Extract     2/10 failed    │
│ 14:07:13  ERROR  API Step    401 Unauth     │
└─────────────────────────────────────────────┘
```

**Features**:

- Real-time streaming
- Level/Step/Time filters
- Secret masking (***)
- Structured payload inspection
- Export to JSON/NDJSON

### Debug Controls

| Action | Behavior | Use Case |
|--------|----------|----------|
| **Step Into** | Enter subflow/try block | Detailed debugging |
| **Step Over** | Execute as black box | Quick execution |
| **Step Out** | Return to parent | Exit current scope |
| **Breakpoint** | Pause at step | Inspect state |

---

## Best Practices

### Flow Design Principles

1. **Start Small**: Build and test incrementally
2. **Use Subflows**: Group related logic (5-10 steps max)
3. **Handle Errors**: Wrap risky operations in Try blocks
4. **Version Control**: Save to branches, not direct to production
5. **Document Intent**: Use descriptive step and variable names

### Performance Optimization

| Strategy | Implementation | Impact |
|----------|----------------|--------|
| **Parallel Processing** | Split independent operations | Reduce total time |
| **Caching** | Store frequently used lookups | Reduce API calls |
| **Batch Operations** | Group similar operations | Reduce overhead |
| **Selective Logging** | Disable DEBUG in production | Reduce volume |

### Security Checklist

- [ ] All secrets in Vaults (never in code/config)
- [ ] Credential steps for secret injection
- [ ] Environment-specific configurations
- [ ] Approval workflow for Knowledge Files
- [ ] Masked logging for sensitive data
- [ ] Access controls on flows and vaults
- [ ] Expiration dates on secrets
- [ ] Audit trail for changes

---

## Decision Trees

### When to Use Which Step Type?

```
Need to process data?
├─ YES → Is it simple extraction?
│  ├─ YES → Use Evaluate Step
│  └─ NO → Need custom logic?
│     ├─ YES → Use Code Step (Python)
│     └─ NO → Use Document Extraction (AI)
└─ NO → Need external integration?
   ├─ YES → Have OpenAPI spec?
   │  ├─ YES → Import as Custom Integration
   │  └─ NO → Use generic API Step
   └─ NO → Need conditional logic?
      ├─ YES → Use Logic Step (If/Switch)
      └─ NO → Use standard processing steps
```

### Error Handling Strategy

```
Operation might fail?
├─ YES → Critical to flow?
│  ├─ YES → Wrap in Try block
│  │  └─ Create Exception Flow
│  │     ├─ Log error
│  │     ├─ Send alerts
│  │     └─ Decide: Retry/Skip/Fail
│  └─ NO → Add inline error checking
└─ NO → Continue normal flow
```

### Environment Strategy

```
Multiple deployment targets?
├─ YES → Create environment files
│  ├─ dev.json (development URLs, features ON)
│  ├─ staging.json (staging URLs, features mixed)
│  └─ prod.json (production URLs, features stable)
└─ NO → Use global variables only
```

---

## Common Patterns & Solutions

### Pattern: File Processing Pipeline

```
Trigger (file upload)
→ Validate File (subflow)
  → Check extension
  → Verify size
  → Validate format
→ Try Block
  → Extract Data (Document Extraction)
  → Transform (Code Step)
  → Store Results (File Step)
  → Queue for Processing (Work Item)
→ Exception Flow
  → Log failure
  → Move to error folder
  → Send notification
```

### Pattern: Multi-System Integration

```
Trigger (business event)
→ Parallel Split
  → Branch 1: Query CRM (API Step)
  → Branch 2: Check Inventory (Custom Integration)
  → Branch 3: Get Pricing (Lookup Step)
→ Join (wait for all)
→ Business Logic (Evaluate/Code)
→ Update Systems
  → Update CRM
  → Create Order
  → Send Confirmation
```

### Pattern: Approval Workflow

```
Trigger (submission)
→ Validate Input
→ Check Rules (Logic Step)
→ Route by Amount
  ├─ < $1000: Auto-approve
  ├─ $1000-$5000: Manager approval
  └─ > $5000: Executive approval
→ Send Notifications
→ Wait for Response (with timeout)
→ Process Decision
→ Update Records
```

---

## Troubleshooting Guide

### Common Issues & Solutions

| Issue | Likely Cause | Solution |
|-------|-------------|----------|
| Variable undefined | Typo or wrong scope | Check spelling, verify upstream step outputs |
| Secret not resolved | Missing permissions | Check vault access, verify credential step config |
| Flow won't save | Validation error | Check for circular dependencies, invalid expressions |
| Slow performance | Too much logging | Disable DEBUG level, use selective logging |
| API failures | Environment mismatch | Verify correct environment selected |

### Debug Checklist

1. Check variable names and scoping
2. Verify environment selection
3. Confirm secret permissions
4. Review step connections
5. Check expression syntax
6. Validate JSON structures
7. Review error logs
8. Test with minimal data first

---

## Appendix: Quick References

### Variable Naming Conventions

- Use snake_case: `input_file`, `customer_id`
- Prefix by source: `api_response`, `db_result`
- Be descriptive: `validated_email` not `email2`

### Required Fields by Step Type

| Step | Required Configuration |
|------|------------------------|
| HTTP Trigger | At least one field definition |
| Evaluate | Expression and output variable |
| Logic | Condition expression |
| File | Input file and storage connection |
| Work Item | Queue connection and items |
| API | URL and method |
| Credential | Vault and secret selection |

### Serverless Workflow DSL Alignment

This system aligns with Serverless Workflow 1.0.0 specification:

- Event-driven triggers
- Service-oriented integration
- Function invocation support
- State management
- Error handling patterns
- Parallel execution
- Conditional branching

---

*This document serves as a comprehensive reference for System Integrators creating enterprise workflows. It should be used in conjunction with platform-specific documentation and security policies.*
