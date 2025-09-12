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

### 1. List Configurations

Get a paginated list of configurations, optionally filtered by project.

```http
GET /configurations?page=1&projectId=project-uuid
```

**Query Parameters:**

- `page` (optional): Page number for pagination (default: 1)
- `projectId` (optional): Filter configurations by project ID

**Example Request:**

```bash
curl -X GET "https://your-api.com/configurations?page=1&projectId=01234567-89ab-cdef-0123-456789abcdef" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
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
      "description": "API configuration settings",
      "value": {
        "baseUrl": "https://api.example.com",
        "timeout": 30000,
        "retries": 3
      },
      "createdAt": "2025-09-13T10:00:00Z",
      "createdBy": "01234567-89ab-cdef-0123-456789abcdef",
      "updatedAt": null,
      "updatedBy": null,
      "deletedAt": null,
      "deletedBy": null
    }
  ],
  "total": 1,
  "page": 1
}
```

### 2. Create Configuration

Create a new configuration with JSON validation.

```http
POST /configurations
```

**Request Body:**

```json
{
  "projectId": "01234567-89ab-cdef-0123-456789abcdef",
  "name": "database-config",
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
curl -X POST "https://your-api.com/configurations" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "01234567-89ab-cdef-0123-456789abcdef",
    "name": "database-config",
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
    "description": "Database connection settings",
    "value": {
      "host": "localhost",
      "port": 5432,
      "database": "myapp",
      "ssl": true
    },
    "createdAt": "2025-09-13T10:00:00Z",
    "createdBy": "01234567-89ab-cdef-0123-456789abcdef",
    "updatedAt": null,
    "updatedBy": null,
    "deletedAt": null,
    "deletedBy": null
  }
}
```

### 3. Get Configuration

Retrieve a specific configuration by ID.

```http
GET /configurations/:id
```

**Example Request:**

```bash
curl -X GET "https://your-api.com/configurations/01234567-89ab-cdef-0123-456789abcdef" \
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
    "description": "Database connection settings",
    "value": {
      "host": "localhost",
      "port": 5432,
      "database": "myapp",
      "ssl": true
    },
    "createdAt": "2025-09-13T10:00:00Z",
    "createdBy": "01234567-89ab-cdef-0123-456789abcdef",
    "updatedAt": null,
    "updatedBy": null,
    "deletedAt": null,
    "deletedBy": null
  }
}
```

### 4. Update Configuration

Update an existing configuration. Only provided fields will be updated.

```http
PATCH /configurations/:id
```

**Request Body:**

```json
{
  "id": "01234567-89ab-cdef-0123-456789abcdef",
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
curl -X PATCH "https://your-api.com/configurations/01234567-89ab-cdef-0123-456789abcdef" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "01234567-89ab-cdef-0123-456789abcdef",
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
    "description": "Updated database connection settings",
    "value": {
      "host": "production-db.example.com",
      "port": 5432,
      "database": "myapp_prod",
      "ssl": true,
      "connectionLimit": 10
    },
    "createdAt": "2025-09-13T10:00:00Z",
    "createdBy": "01234567-89ab-cdef-0123-456789abcdef",
    "updatedAt": "2025-09-13T11:00:00Z",
    "updatedBy": "01234567-89ab-cdef-0123-456789abcdef",
    "deletedAt": null,
    "deletedBy": null
  }
}
```

### 5. Delete Configuration

Soft delete a configuration (maintains audit trail).

```http
DELETE /configurations/:id
```

**Example Request:**

```bash
curl -X DELETE "https://your-api.com/configurations/01234567-89ab-cdef-0123-456789abcdef" \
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
  id: string;                    // UUID v7
  tenantId: string;             // UUID of the tenant
  projectId: string;            // UUID of the project
  name: string;                 // Configuration name (max 255 chars)
  description: string | null;   // Optional description (max 1000 chars)
  value: Record<string, any>;   // JSON configuration data
  createdAt: string;            // ISO timestamp
  createdBy: string;            // UUID of creator
  updatedAt: string | null;     // ISO timestamp of last update
  updatedBy: string | null;     // UUID of last updater
  deletedAt: string | null;     // ISO timestamp of deletion
  deletedBy: string | null;     // UUID of deleter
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

### Configuration Name

- Required for creation
- Maximum 255 characters
- Must be unique per project (case-sensitive)
- Cannot be changed after creation

### Configuration Value

- Must be valid JSON
- Automatically validated on create/update operations
- Stored as JSONB for efficient querying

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
  "message": "Configuration with this name already exists in the project"
}
```

## Usage Examples

### Environment-specific Configurations

```javascript
// Development environment config
const devConfig = {
  "projectId": "my-project-id",
  "name": "env-development",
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
- Unique constraint: `(tenant_id, project_id, name, deleted_at)`
- Performance index: `(tenant_id, project_id)`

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
