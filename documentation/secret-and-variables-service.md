# Secret and Environment Variables Service

A focused environment variables management service built with Encore.ts, providing secure storage and hierarchical precedence resolution for environment-based variable management.

## Features

### � Environment-Based Architecture

- Environment-centric variable management
- Simplified data structure using Azure Table Storage
- Direct environment access without organization hierarchy

### 🔐 Security & Encryption

- AES-256-GCM encryption for all variable values
- Consistent encryption across all environments
- Local development mocking with configurable secrets via `secrets.local.cue`

### 📊 Variable Precedence & Scoping

- **Workspace-level**: Environment-wide defaults
- **Agent-level**: Agent-specific overrides
- **Flow-level**: Workflow-specific variables (highest precedence)
- Server-side variable reference resolution (e.g., `${OTHER_VAR}`)
- Circular dependency detection

### 🚀 Local Development

- Complete offline functionality with Azurite Table Storage emulation
- Mock encryption using local keys
- No external dependencies required

## Architecture

### Service Structure

```text
/services/secret/
├── encore.service.ts           # Service definition
├── api.ts                     # REST API endpoints
├── controllers/               # Business logic controllers
│   ├── environment.controller.ts
│   └── variable.controller.ts
├── dto/                       # Data Transfer Objects
│   ├── create-environment.dto.ts
│   ├── environment-response.dto.ts
│   ├── list-environments.dto.ts
│   ├── list-variables.dto.ts
│   ├── resolve-variables-response.dto.ts
│   ├── resolve-variables.dto.ts
│   ├── resolved-variable.dto.ts
│   ├── update-environment.dto.ts
│   ├── upsert-variable.dto.ts
│   ├── variable-response.dto.ts
│   └── variable-scope.dto.ts
├── interfaces/                # TypeScript interfaces
│   └── azure-table.interfaces.ts
├── routes/                    # API route definitions
│   ├── environment.routes.ts
│   └── variable.routes.ts
├── utils/                     # Utility classes
│   ├── azure-encryption.utils.ts
│   ├── azure-table-client.utils.ts
│   ├── id-generator.utils.ts
│   ├── validation.utils.ts
│   └── variable-precedence.utils.ts
└── tests/                     # Unit tests
    ├── uuid-generation.test.ts
    ├── uuid-validation.test.ts
    └── variable-encryption.test.ts
```

### Data Models

#### Environments

- **PartitionKey**: "ENV"
- **RowKey**: environmentId
- Environment-specific configuration and metadata

#### Variables

- **PartitionKey**: environmentId
- **RowKey**: "scope:key[:scopeId]"
- AES-256-GCM encrypted values with nonce

#### Work Items

- **PartitionKey**: organizationId (legacy structure)
- **RowKey**: workItemId
- Work item tracking with environment association

## API Endpoints

### Environment Management

- `POST /environment` - Create environment
- `GET /environments` - List environments

### Variable Management

- `PUT /environment/:environmentId/variable` - Create/update variable
- `GET /environment/:environmentId/variables` - List variables with optional scope filtering

### Variable Resolution

- `GET /environment/:environmentId/resolve` - Resolve variables with precedence rules

## Local Development Setup

The Secret Service is designed for complete offline development with realistic cloud emulation. All data is persisted locally using Azurite Table Service, providing full Azure Table Storage compatibility, while encryption uses mock keys for development.

### 1. Prerequisites

- **Node.js** (v18 or later)
- **Encore CLI** installed globally (`npm install -g @encore.dev/cli`)
- **pnpm** package manager

### 2. Install and Start Azurite

The service uses Azurite for local Azure Table Storage emulation:

```bash
# Install Azurite globally
npm install -g azurite

# Start Azurite Table Service (in a separate terminal)
azurite-table --location /tmp/azurite --debug /tmp/azurite-debug.log

# Alternative: Start all Azurite services
azurite --location /tmp/azurite --debug /tmp/azurite-debug.log
```

Azurite will start on default ports:

- **Table Service**: `http://127.0.0.1:10002`
- **Blob Service**: `http://127.0.0.1:10000`
- **Queue Service**: `http://127.0.0.1:10001`

The Secret Service automatically connects to the Table Service at `http://127.0.0.1:10002` for local development.

### 3. Configure Local Secrets

The service requires local secrets configuration. Create or update `.secrets.local.cue` in the `/services` directory:

```cue
// Secret Service Configuration
AESKey: "your-32-byte-base64-encoded-encryption-key-here"
KubernetesConfig: "your-k8s-config-as-base64-string"
```

**Important Notes:**

- Replace the placeholder values with actual secure keys
- The AESKey must be exactly 32 bytes when base64 decoded
- Never use development keys in production environments

### 3. Azurite Table Storage Structure

The service automatically creates and manages the following Azure Tables in Azurite:

**Azure Tables:**

- **environments** - Environment definitions and configurations
- **variables** - Encrypted variable storage with scoping
- **workitems** - Work item tracking and metadata

**Connection Details:**

- **Service**: Azurite Table Storage
- **Endpoint**: `http://127.0.0.1:10002/devstoreaccount1`
- **Account Name**: `devstoreaccount1`
- **Account Key**: `Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==`

The service uses the Azure Table Storage SDK (`@azure/data-tables`) for all operations, providing realistic cloud behavior during local development.

### 4. Start the Development Environment

```bash
# Navigate to services directory
cd /path/to/platform-core/services

# Install dependencies (if not already done)
pnpm install

# Start Encore development server
encore run --watch=false

# Or with watch mode for auto-restart
encore run
```

**Service Endpoints:**

- **API Base URL**: `http://127.0.0.1:4000`
- **Development Dashboard**: `http://127.0.0.1:9400/[app-id]`

### 5. Verify Local Setup

Test the service is running correctly by creating an environment and variable:

### 6. Local Development Features

**✅ Complete Offline Operation:**

- No Azure Table Storage required
- No Kubernetes cluster needed
- No external dependencies

**✅ Data Persistence:**

- All data stored in Azurite Table Service
- Automatic file creation and management
- Data survives service restarts

**✅ Encryption Simulation:**

- Uses mock AES-256-GCM encryption
- Organization-specific key simulation
- Maintains production encryption compatibility

**✅ Kubernetes Secrets Simulation:**

- File-based secret storage
- TTL cleanup simulation
- Workflow lifecycle management

### 7. Development Workflow

1. **Create Environment:**

   ```bash
   # Create environment
   curl -X POST http://127.0.0.1:4000/environments \
     -H "Content-Type: application/json" \
     -d '{"environmentId": "local", "name": "Local Development", "createdBy": "developer"}'
   ```

2. **Manage Variables:**

   ```bash
   # Set a variable
   curl -X PUT http://127.0.0.1:4000/environments/local/variables \
     -H "Content-Type: application/json" \
     -d '{"scope": "workspace", "key": "API_URL", "value": "http://localhost:3000", "createdBy": "developer"}'

   # List variables
   curl http://127.0.0.1:4000/environments/local/variables

   # List variables by scope
   curl "http://127.0.0.1:4000/environments/local/variables?scope=workspace"
   ```

3. **Test Variable Resolution:**

   ```bash
   # Resolve variables with precedence
   curl -X POST http://127.0.0.1:4000/environments/local/resolve \
     -H "Content-Type: application/json" \
     -d '{"workspaceId": "default", "agentId": "test-agent", "flowId": "test-flow"}'
   ```

### 8. Debugging Local Development

**Check Azurite Storage:**

```bash
# Install Azure Storage Explorer or use Azure CLI to inspect tables
az storage table list --connection-string "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;TableEndpoint=http://127.0.0.1:10002/devstoreaccount1;"

# Or check service logs for table operations
encore logs --env=local
```

**Common Issues:**

1. **Permission Errors:**

   ```bash
   # Ensure write permissions to temp directories
   mkdir -p /tmp/env-vars-table-storage /tmp/env-vars-k8s-secrets
   chmod 755 /tmp/env-vars-table-storage /tmp/env-vars-k8s-secrets
   ```

2. **Service Won't Start:**

   ```bash
   # Check Encore logs
   encore logs --env=local

   # Verify secrets configuration
   encore secret list --type=local
   ```

3. **Clear Local Data:**

   ```bash
   # Stop Azurite and clear storage
   pkill azurite
   rm -rf /tmp/azurite

   # Restart Azurite - service will recreate tables on next startup
   azurite-table --location /tmp/azurite --debug /tmp/azurite-debug.log
   ```

### 9. Development vs Production Differences

| Feature            | Local Development        | Production                 |
| ------------------ | ------------------------ | -------------------------- |
| **Storage**        | Azurite Table Service    | Azure Table Storage        |
| **Encryption**     | Mock keys (configurable) | Production encryption keys |
| **Authentication** | Encore dev auth          | Full JWT validation        |
| **Persistence**    | Azurite storage          | Azure cloud storage        |
| **Monitoring**     | Local logs only          | Full observability stack   |

### 10. Testing API Endpoints

Use the **Encore Development Dashboard** at `http://127.0.0.1:9400/[app-id]` for:

- Interactive API testing
- Request/response inspection
- Service topology visualization
- Real-time logging

Or use any HTTP client (curl, Postman, etc.) with the base URL `http://127.0.0.1:4000`.

## Usage Examples

### Create Environment

```typescript
// Create environment
const env = await createEnvironment({
  environmentId: "production",
  name: "Production",
  createdBy: "admin",
});
```

### Manage Variables

```typescript
// Create workspace-level variable (environment default)
await upsertVariable({
  environmentId: "production",
  scope: "workspace",
  key: "API_BASE_URL",
  value: "https://api.acme.com",
  createdBy: "admin",
});

// Create agent-specific override
await upsertVariable({
  environmentId: "production",
  scope: "agent",
  key: "API_BASE_URL",
  value: "https://api-v2.acme.com",
  agentId: "data-processor",
  createdBy: "admin",
});
```

### Resolve Variables

```typescript
// Resolve with precedence (agent overrides workspace)
const response = await resolveVariables({
  environmentId: "production",
  workspaceId: "default",
  agentId: "data-processor",
  flowId: "workflow-123",
});

// Result: API_BASE_URL = "https://api-v2.acme.com" (agent override)
```

### Variable References

```typescript
// Create variables with references
await upsertVariable({
  environmentId: "production",
  scope: "workspace",
  key: "DATABASE_HOST",
  value: "db.acme.com",
  createdBy: "admin",
});

await upsertVariable({
  environmentId: "production",
  scope: "workspace",
  key: "DATABASE_URL",
  value: "postgresql://user:pass@${DATABASE_HOST}:5432/mydb",
  createdBy: "admin",
});

// Resolution resolves references:
// DATABASE_URL = "postgresql://user:pass@db.acme.com:5432/mydb"
```

## Security Considerations

### Encryption

- All variable values encrypted with AES-256-GCM
- Environment-specific encryption configuration
- Nonce uniqueness for each encrypted value

### Access Control

- Service-level authentication required
- Environment-based isolation
- Audit logging for all operations

### Local Development Security

- Mock keys clearly identifiable
- No production data in local development
- Separate configuration for each environment

## Monitoring & Observability

### Logging

- Structured logging with correlation IDs
- Operation-level tracing
- Error details with context

### Metrics (Future)

- Variable resolution performance
- Encryption/decryption timings
- K8s secret lifecycle tracking

## Testing Strategy

### Unit Tests

- Service layer business logic
- Validation methods
- Error handling scenarios

### Integration Tests

- API endpoint functionality
- Local storage mocking
- End-to-end workflows

### Local Development Testing

```bash
# Run all tests
npm test

# Run specific test suite
npm test environment-variables.service.test.ts

# Run with coverage
npm run test:coverage
```

## Production Deployment

### Prerequisites

- Azure Table Storage account
- Encryption key configuration

### Configuration

Production secrets (managed via Encore Cloud):

```text
SECRETSVC_AZURE_STORAGE_CONNECTION_STRING
```

### Scaling Considerations

- Table Storage partitioning by environment
- Read-heavy workload optimization
- Variable resolution caching (future enhancement)

## Future Enhancements

### Performance

- Variable resolution result caching
- Batch variable operations
- Async encryption for large payloads

### Advanced Features

- Variable versioning and rollback
- Audit trail and change history
- Variable templates and inheritance
- Advanced validation rules
- Import/export functionality

### Security

- Hardware Security Module (HSM) integration
- Role-based access control (RBAC)
- Variable access policies and scoping
- Compliance reporting and audit trails

### Observability

- Detailed metrics and dashboards
- Performance monitoring
- Cost optimization insights

## Troubleshooting

### Common Issues

#### Local Development

```bash
# Clear local storage
rm -rf ./local-data/

# Verify secrets configuration
encore secret list

# Check service logs
encore logs --env=local
```

#### Variable Resolution Issues

- Check variable precedence order (workspace → agent → flow)
- Verify variable key naming conventions
- Review circular dependency warnings in logs
- Validate environment exists before creating variables

---

## Contributing

1. Follow existing code patterns and interfaces
2. Add comprehensive tests for new features
3. Update documentation for API changes
4. Ensure local development mocking works
5. Test both local and production scenarios
