# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Development Commands

### Primary Workflow Commands

```bash
# Start development server (runs Encore)
make dev

# Run tests with Encore
make test

# Lint and fix code (includes type checking)
make lint

# Type check without linting
make type-check

# Build the application
make build
```

### Database Management

```bash
# Complete database setup (migrations, generate, seed)
make setup

# Generate Prisma client
make db-generate

# Run database migrations
make db-migrate

# Reset database
make db-reset

# Seed database with test data
make db-seed

# Open Prisma Studio for database inspection
make db-studio
```

### Service-Specific Development

```bash
# Generate TypeScript client for frontend
make client

# Run Temporal development server
make temporal

# Initialize Cosmos DB containers
make cosmos-init
```

### Python Agent Development

```bash
# Activate virtual environment
source agent/.venv/bin/activate

# Run workflow starter
python -m worker.starter

# Run worker
python -m worker.run
```

## Architecture Overview

### Core Technology Stack

- **Framework**: Encore.ts - TypeScript backend framework with built-in cloud primitives
- **Database**:
  - PostgreSQL (via Prisma ORM) for core data
  - Cosmos DB for work items and document processing
- **Testing**: Vitest with MSW for mocking
- **Code Quality**: Biome for linting/formatting, TypeScript for type checking
- **Workflow Engine**: Temporal for durable execution
- **Authentication**: JWT-based with API keys and SSO support

### Service Architecture

The platform follows a microservices architecture using Encore.ts services:

#### Core Services

- **auth**: Authentication and authorization handler
- **organization**: Multi-organization management with projects
- **user**: User management and identity
- **permission/role**: RBAC system for access control
- **work-item**: Document and flow management (using Cosmos DB)
- **api-key**: Programmatic API access management
- **token**: JWT token generation and validation

#### Infrastructure Services

- **db**: Database connection management with Prisma
- **health**: Service health checks
- **docs**: OpenAPI documentation generation

### Key Architectural Patterns

1. **Multi-Tenancy**: All API operations are organization-scoped with single organization access per request
2. **Authentication Flow**: Token-based auth with support for API keys and SSO
3. **Service Communication**: Services communicate via Encore's type-safe client imports from `~encore/clients`
4. **Database Access**:
   - PostgreSQL accessed via Prisma ORM with generated type-safe client
   - Cosmos DB for document processing with Azure SDK
5. **Error Handling**: Standardized error responses following JSON API specification
6. **Request Validation**: Built-in TypeScript type validation at runtime

### Project Structure

```
platform-core/
├── services/          # Encore microservices
│   ├── */            # Individual service directories
│   │   ├── encore.service.ts  # Service definition
│   │   ├── *.controller.ts    # Request handlers
│   │   ├── *.service.ts       # Business logic
│   │   ├── *.routes.ts        # API endpoints
│   │   └── dto/              # Data transfer objects
│   ├── db/           # Database configuration
│   │   ├── schema.prisma     # Prisma schema
│   │   ├── migrations/       # SQL migrations
│   │   └── client/          # Generated Prisma client
│   └── types/        # Shared TypeScript types
├── agent/            # Python Temporal workers
│   ├── worker/       # Workflow implementation
│   ├── activities/   # Document processing activities
│   └── dsl/         # Domain-specific language models
├── frontend/         # React frontend application
│   ├── app/         # Application code
│   └── service-client/ # Generated TypeScript client
└── libraries/       # Shared utilities and constants
```

### Testing Strategy

- Unit tests alongside source files (`*.test.ts`)
- Integration tests using Encore's test environment
- E2E tests with Pactum for API contract testing
- Test database isolation with automatic cleanup

### Important Conventions

- Use Encore.ts API patterns (`api()`, `api.raw()`, `api.streamIn()`, etc.)
- Follow existing DTO patterns for request/response types
- Maintain organization isolation in all operations
- Use Prisma for all PostgreSQL operations
- Follow existing error handling patterns with `APIError`
- Keep services focused on single domains

### Python Agent Architecture

The `agent/` directory contains a Temporal-based workflow engine with both DSL and document processing capabilities:

1. **DSL Implementation** (`agent/dsl/`):

   - Complete Serverless Workflow 1.0.0 specification
   - Models for tasks, flow control, data handling

2. **Document Processing Module** (`agent/workers/document_processing/`, `agent/workflows/document_processing/`, `agent/activities/document_processing/`):

   - **Workflows**: DocumentProcessingWorkflow (main orchestration), PageProcessingWorkflow (OCR), CreditManagementWorkflow (billing)
   - **Activities**: Upload validation, OCR processing (AWS Textract), structured data extraction, page coordination, status tracking, credit management
   - **Workers**: Separate workers for document processing, OCR, and credit management for independent scaling
   - **Integration**: Can be invoked as subflows from DSL workflows

3. **Core Activities** (`agent/activities/`):

   - HTTP calls, script execution, expression evaluation
   - Intelligence activities for AI-powered processing
   - MCP activities for platform integration
   - Each activity is a separate async function

4. **Workflows** (`agent/workflows/`):

   - DSL workflow orchestration with complex flow control
   - Document processing workflows for complete pipeline
   - Fork/join, switch, try/catch, loops support
   - Subflow invocation for modular workflow composition

5. **Worker** (`agent/worker/`):
   - Temporal worker processes for distributed execution
   - Handles workflow and activity execution
   - Separate specialized workers for document processing tasks

### Key Patterns & Conventions

1. **API Design**:

   - All endpoints organization-scoped
   - Use `OrganizationParams` for organization context
   - Return JSON API compliant responses
   - Authentication required on all endpoints

2. **TypeScript Conventions**:

   - Strict mode enabled
   - Use Biome for formatting (80 char lines, 2 spaces)
   - Prefer type imports: `import type { ... }`
   - Services use dependency injection pattern

3. **Python Conventions**:

   - Use `ruff` for linting/formatting
   - Type hints required (Pydantic models)
   - Async/await patterns throughout
   - Follow PEP 8 with 88 char line length

4. **Testing Strategy**:
   - Unit tests: Vitest for TS, pytest for Python
   - Integration tests: Test service interactions
   - E2E tests: Pactum for API testing
   - Mock external services with MSW

### Working with Workflows

The platform provides a complete workflow management system combining TypeScript API layer with Python Temporal execution:

#### Workflow API Service (`services/workflow/`)

The TypeScript workflow service provides:

1. **REST API Endpoints** (Currently Implemented):

   - `POST /workflow/validate`: Validate Serverless Workflow 1.0.0 specs
   - `POST /workflow/create`: Create new workflows with PostgreSQL storage
   - `POST /workflow/simulate`: Test workflows with sample data

   **Planned Endpoints**:

   - `PUT /workflow/:id`: Update workflows with version control
   - `GET /workflow/:id`: Retrieve workflow details with version history
   - `GET /workflows`: List workflows with filtering

2. **Key Features**:

   - Serverless Workflow 1.0.0 specification validation
   - Workflow simulation without Temporal execution
   - Version management using RFC 6902 JSON Patches
   - PostgreSQL JSONB storage with patch-based version control
   - Optimistic locking for concurrent updates (FlowLock table)
   - SHA-256 hash verification for patch integrity
   - Integration with Python bridge service (planned)

3. **Workflow JSON Structure**:
   - **specification**: Serverless Workflow 1.0.0 spec
   - **temporalConfig**: Temporal-specific settings (taskQueue, timeouts)
   - **frontendConfig**: UI display configuration (icons, categories, tags)
   - **metadata**: Version, ownership, organization isolation

#### Python Temporal Integration (`agent/`)

When modifying workflow functionality:

1. **DSL Models** (`agent/dsl/`): Define workflow structure
2. **Activities** (`agent/activities/`): Implement task execution
3. **Workflows** (`agent/workflows/`): Orchestrate task flow
4. **Tests** (`agent/tests/`): Validate behavior

#### Complete Workflow Flow

```
Frontend → Workflow API → Python Bridge → Temporal Worker → Activities
   ↓           ↓              ↓              ↓             ↓
PostgreSQL  Validation   DSL Parsing    Execution    Task Results
(JSONB)    (Mock/Basic)  (Planned)      (Planned)    (Planned)
```

### Database Schema Management

1. **Schema Location**: `services/db/schema.prisma`
2. **Making Changes**:

   ```bash
   # Edit schema.prisma
   make db-migrate   # Generate and apply migration
   make db-studio    # Verify changes in UI
   ```

3. **Multiple Databases**: Schema includes both PostgreSQL and Cosmos models

### Environment & Configuration

1. **Encore Secrets**: Managed via editing `services/.secrets.local.cue`
2. **Environment Variables**:
   - Development: `.env` files
   - Production: container env vars
3. **Python Config**: Uses environment variables directly

### Debugging Tips

1. **Encore Dashboard**: `http://localhost:9400` when running `make dev`
2. **Prisma Studio**: `make db-studio` for database inspection
3. **Temporal UI**: Check workflow execution status
4. **Logs**: Encore provides structured logging automatically

### Common Development Tasks

1. **Adding a New Service**:

   - Create directory in `services/`
   - Define service with Encore decorators
   - Add to `encore.app` configuration

2. **Adding a New Workflow Activity**:

   - Create activity function in `agent/activities/` (or `agent/activities/document_processing/` for document-specific)
   - Register in `agent/worker/run.py` (or specific worker file for document processing)
   - Add corresponding DSL model if needed
   - Update validation in `agent/utils/workflow_validation.py`
   - Add simulation support in `agent/utils/workflow_simulation.py`

3. **Using Document Processing as Subflow**:

   - Custom workflows can be invoked from DSL workflows using the `do` task
   - Example:

     ```yaml
     do:
       - callDocPrep:
           call: doc_prep:1.0.0
           with:
             file: ${ .blob_url }
           output:
             as:
               ocr_results: ${ . }
           metadata:
             type: "module"
       - callLLMExtraction:
           call: llm_extraction:1.0.0
           with:
             json_files: ${ .ocr_results.json_files }
             prompt: "Extract the following information from this document"
             fields:
               - key: "date"
                 description: "The date of the document"
                 field_type: "date"
               - key: "amount"
                 description: "The total amount or value"
                 field_type: "number"
     ```

   - Ensure document processing workers are running for subflow execution

4. **Modifying Database Schema**:

   - Edit `schema.prisma`
   - Run `make db-migrate`
   - Update corresponding TypeScript types

5. **Adding Tests**:
   - TypeScript: Add `.spec.ts` files alongside code
   - Python: Add to `agent/tests/` following pytest conventions
   - E2E: Add to `tests/` directory

## Dependencies

Always check dependency scores with the depscore tool when you add a new dependency. If the score is low, consider using an alternative library or writing the code yourself. If you are unsure about the score, ask for a review from someone with more experience. When checking dependencies, make sure to also check the imports not just the pyproject.toml/package.json/dependency file.
