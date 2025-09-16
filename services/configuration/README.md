# Configuration Service

A comprehensive configuration management service built with Encore.ts that provides secure, multi-tenant configuration storage with JSON validation and project-level access control.

## Overview

The Configuration service allows you to store and manage configuration data as JSON objects, scoped to specific projects within your tenant. It provides full CRUD operations with built-in validation, authentication, and authorization.

## Features

- 🏗️ **Full CRUD Operations** - Create, read, update, delete configurations
- 🔒 **Multi-tenant Security** - Tenant isolation with project-level access control
- ✨ **JSON Validation** - Automatic validation of configuration values
- 📊 **Pagination** - Efficient listing with pagination support
- 🗄️ **Soft Delete** - Audit trail with soft delete pattern
- 🚀 **Performance** - Optimized indexing for fast queries
- 🔑 **Authentication** - JWT-based authentication required

## API Endpoints

### List Configurations

Retrieve all configurations with optional filtering.

**Endpoint:** `GET /configuration`

**Query Parameters:**

- `page` (optional): Page number for pagination (default: 1, min: 1, max: 100)
- `projectId` (optional): Filter by project ID (UUID)
- `environmentId` (optional): Filter by environment ID (UUID)

**Example Request:**

```http
GET /configuration?page=1&projectId=01234567-89ab-cdef-0123-456789abcdef&environmentId=550e8400-e29b-41d4-a716-446655440000
```

**Example Response:**

```json
{
  "data": [
    {
      "id": "01234567-89ab-cdef-0123-456789abcdef",
      "tenantId": "01234567-89ab-cdef-0123-456789abcdef",
      "projectId": "01234567-89ab-cdef-0123-456789abcdef",
      "name": "api-settings",
      "environmentId": "550e8400-e29b-41d4-a716-446655440000",
      "description": "API configuration settings",
      "value": {
        "baseUrl": "https://api.example.com",
        "timeout": 30000,
        "retries": 3
      },
      "createdAt": "2025-09-13T10:00:00Z",
      "updatedAt": null
    }
  ],
  "total": 1,
  "page": 1
}
```

### Create Configuration

Create a new configuration with JSON validation.

**Endpoint:** `POST /configuration`

**Request Body:**

```json
{
  "projectId": "01234567-89ab-cdef-0123-456789abcdef",
  "name": "database-config",
  "environmentId": "550e8400-e29b-41d4-a716-446655440000",
  "description": "Database connection settings",
  "value": {
    "host": "localhost",
    "port": 5432,
    "database": "myapp",
    "ssl": true
  }
}
```

**Example Request:**

```bash
curl -X POST "https://your-api.com/configuration" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "01234567-89ab-cdef-0123-456789abcdef",
    "name": "database-config",
    "environmentId": "550e8400-e29b-41d4-a716-446655440000",
    "description": "Database connection settings",
    "value": {
      "host": "localhost",
      "port": 5432,
      "database": "myapp",
      "ssl": true
    }
  }'
```

**Example Response:**

```json
{
  "data": {
    "id": "01234567-89ab-cdef-0123-456789abcdef",
    "tenantId": "01234567-89ab-cdef-0123-456789abcdef",
    "projectId": "01234567-89ab-cdef-0123-456789abcdef",
    "name": "database-config",
    "environmentId": "550e8400-e29b-41d4-a716-446655440000",
    "description": "Database connection settings",
    "value": {
      "host": "localhost",
      "port": 5432,
      "database": "myapp",
      "ssl": true
    },
    "createdAt": "2025-09-13T10:00:00Z",
    "updatedAt": null
  }
}
```

### Get Configuration

Retrieve a specific configuration by ID.

**Endpoint:** `GET /configuration/:id`

**Example Request:**

```bash
curl -X GET "https://your-api.com/configuration/01234567-89ab-cdef-0123-456789abcdef" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Example Response:**

```json
{
  "data": {
    "id": "01234567-89ab-cdef-0123-456789abcdef",
    "tenantId": "01234567-89ab-cdef-0123-456789abcdef",
    "projectId": "01234567-89ab-cdef-0123-456789abcdef",
    "name": "database-config",
    "environmentId": "550e8400-e29b-41d4-a716-446655440000",
    "description": "Database connection settings",
    "value": {
      "host": "localhost",
      "port": 5432,
      "database": "myapp",
      "ssl": true
    },
    "createdAt": "2025-09-13T10:00:00Z",
    "updatedAt": null
  }
}
```

### Update Configuration

Update an existing configuration. Only provided fields will be updated.

**Endpoint:** `PATCH /configuration/:id`

**Request Body:**

```json
{
  "id": "01234567-89ab-cdef-0123-456789abcdef",
  "name": "database-config",
  "environmentId": "550e8400-e29b-41d4-a716-446655440000",
  "description": "Updated database connection settings",
  "value": {
    "host": "production-db.example.com",
    "port": 5432,
    "database": "myapp_prod",
    "ssl": true,
    "connectionLimit": 10
  }
}
```

**Example Request:**

```bash
curl -X PATCH "https://your-api.com/configuration/01234567-89ab-cdef-0123-456789abcdef" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "01234567-89ab-cdef-0123-456789abcdef",
    "name": "database-config",
    "environmentId": "550e8400-e29b-41d4-a716-446655440000",
    "description": "Updated database connection settings",
    "value": {
      "host": "production-db.example.com",
      "port": 5432,
      "database": "myapp_prod",
      "ssl": true,
      "connectionLimit": 10
    }
  }'
```

**Example Response:**

```json
{
  "data": {
    "id": "01234567-89ab-cdef-0123-456789abcdef",
    "tenantId": "01234567-89ab-cdef-0123-456789abcdef",
    "projectId": "01234567-89ab-cdef-0123-456789abcdef",
    "name": "database-config",
    "environmentId": "550e8400-e29b-41d4-a716-446655440000",
    "description": "Updated database connection settings",
    "value": {
      "host": "production-db.example.com",
      "port": 5432,
      "database": "myapp_prod",
      "ssl": true,
      "connectionLimit": 10
    },
    "createdAt": "2025-09-13T10:00:00Z",
    "updatedAt": "2025-09-13T11:00:00Z"
  }
}
```

### Delete Configuration

Soft delete a configuration (maintains audit trail).

**Endpoint:** `DELETE /configuration/:id`

**Example Request:**

```bash
curl -X DELETE "https://your-api.com/configuration/01234567-89ab-cdef-0123-456789abcdef" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Example Response:**

```http
HTTP/1.1 204 No Content
```

## Data Types

### Configuration Object

```typescript
interface ConfigurationResponseDto {
  id: string & IsUUID;                    // UUID v7
  tenantId: tenantId & IsUUID;           // UUID of the tenant
  projectId: string & IsUUID;            // UUID of the project
  name: string;                          // Configuration name (max 255 chars)
  environmentId: string & IsUUID;        // Environment UUID
  description: string | null;           // Optional description (max 1000 chars)
  value: Record<string, any>;           // JSON configuration data
  createdAt: Date;                      // ISO timestamp
  updatedAt: Date | null;               // ISO timestamp of last update
}
```

### Request DTOs

#### CreateConfigurationDto

```typescript
interface CreateConfigurationDto {
  projectId: string & IsUUID;           // Required: Project UUID
  name: string & (MinLen<1> & MaxLen<255>); // Required: Configuration name
  environmentId: string & IsUUID;       // Required: Environment UUID
  description?: string & MaxLen<1000>;  // Optional: Description
  value: Record<string, any>;           // Required: JSON configuration data
}
```

#### ListConfigurationsDto

```typescript
interface ListConfigurationsDto {
  page?: Query<number & (Min<1> & Max<100>)>; // Optional: Page number
  projectId?: Query<string & IsUUID>;         // Optional: Filter by project
  environmentId?: Query<string & IsUUID>;     // Optional: Filter by environment
}
```

#### UpdateConfigurationDto

```typescript
interface UpdateConfigurationDto {
  id: string & IsUUID;                  // Required: Configuration ID
  name: string & (MinLen<1> & MaxLen<255>); // Required: Configuration name
  environmentId: string & IsUUID;       // Required: Environment UUID
  description?: string & MaxLen<1000>;  // Optional: Description
  value: Record<string, any>;           // Required: JSON configuration data
}
```

## Authentication

All endpoints require authentication via JWT token in the Authorization header:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

## Permissions

The service uses role-based permissions with the following scopes:

- `configuration:list` - List configurations
- `configuration:create` - Create new configurations
- `configuration:read` - Read specific configurations
- `configuration:update` - Update existing configurations
- `configuration:delete` - Delete configurations

## Validation Rules

### UUID Validation

All ID fields use `IsUUID` validation with the pattern:

```regex
^[0-9a-f]{8}-[0-9a-f]{4}-[0-7][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$
```

### Configuration Name

- Required for creation and updates
- Minimum 1 character, maximum 255 characters
- Must be unique per project and environment (case-sensitive)

### Environment ID

- Required for creation and updates
- Must be a valid UUID
- References the environment record
- Used to enforce tenant isolation and access control

### Description

- Optional field
- Maximum 1000 characters when provided

### Configuration Value

- Must be a valid JSON object
- Automatically validated on create/update operations
- Stored as JSONB for efficient querying

### Pagination

- Page parameter must be between 1 and 100
- Defaults to page 1 if not specified

### Unique Constraint

- Configurations are unique by the combination of: tenant + project + name + environmentId
- This allows the same configuration name to exist in different environments within the same project

### Project Access

- Users can only access configurations in projects they have permission for
- Project access is validated on all operations

## Error Responses

### 400 Bad Request

```json
{
  "code": "invalid_argument",
  "message": "Invalid JSON in configuration value"
}
```

```json
{
  "code": "invalid_argument", 
  "message": "Invalid UUID format"
}
```

### 401 Unauthorized

```json
{
  "code": "unauthenticated",
  "message": "Authentication required"
}
```

### 403 Forbidden

```json
{
  "code": "permission_denied",
  "message": "Insufficient permissions for this project"
}
```

### 404 Not Found

```json
{
  "code": "not_found",
  "message": "Configuration not found"
}
```

### 409 Conflict

```json
{
  "code": "already_exists",
  "message": "Configuration with this name and environment already exists for this project"
}
```

## Usage Examples

### Environment-specific Configurations

```javascript
// Development environment config
const devConfig = {
  "projectId": "my-project-id",
  "name": "env-development",
  "environmentId": "123e4567-e89b-12d3-a456-426614174000",
  "description": "Development environment settings",
  "value": {
    "apiUrl": "http://localhost:3000",
    "debugMode": true,
    "logLevel": "debug"
  }
};

// Production environment config
const prodConfig = {
  "projectId": "my-project-id", 
  "name": "env-production",
  "environmentId": "550e8400-e29b-41d4-a716-446655440000",
  "description": "Production environment settings",
  "value": {
    "apiUrl": "https://api.myapp.com",
    "debugMode": false,
    "logLevel": "error"
  }
};
```

### Feature Flags

```javascript
const featureFlags = {
  "projectId": "my-project-id",
  "name": "feature-flags",
  "environmentId": "456e7890-e12f-34g5-h678-901234567890",
  "description": "Feature toggle configuration",
  "value": {
    "newUserInterface": true,
    "advancedReporting": false,
    "betaFeatures": true,
    "maintenanceMode": false
  }
};
```

### Service Integration Settings

```javascript
const integrationConfig = {
  "projectId": "my-project-id",
  "name": "external-services",
  "environmentId": "550e8400-e29b-41d4-a716-446655440000",
  "description": "Third-party service configurations",
  "value": {
    "emailService": {
      "provider": "sendgrid",
      "rateLimit": 1000,
      "templates": {
        "welcome": "template-123",
        "reset": "template-456"
      }
    },
    "paymentGateway": {
      "provider": "stripe",
      "webhookUrl": "https://api.myapp.com/webhooks/stripe"
    }
  }
};
```

## Database Schema

The configuration service uses the following database table:

```sql
CREATE TABLE "tenant"."configurations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "environmentId" UUID NOT NULL,
    "description" VARCHAR(1000),
    "value" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6),
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,
    
    CONSTRAINT "configurations_pkey" PRIMARY KEY ("tenant_id","id")
);
```

**Indexes:**

- Primary key: `(tenant_id, id)`
- Unique constraint: `(tenant_id, project_id, name, environmentId, deleted_at)`
- Performance index: `(tenant_id, project_id)`
- Environment filter index: `(tenant_id, project_id, environmentId)`

## Development

### Running Locally

```bash
# Start the development environment
make setup

# Run the service
encore run

# Run migrations
make db-migrate

# Generate Prisma client
make db-generate
```

### Testing

```bash
# Run unit tests
npm test

# Run integration tests
npm run test:integration

# Run linting
make lint
```

## Contributing

1. Follow the existing code patterns and conventions
2. Add appropriate tests for new functionality
3. Update documentation for API changes
4. Ensure all linting and type checking passes

## Security Considerations

- All configuration values are stored as JSONB and should not contain sensitive secrets
- Use the separate Secrets service for storing sensitive data like API keys and passwords
- Configuration access is controlled by project-level permissions
- All operations are logged with user attribution for audit purposes
