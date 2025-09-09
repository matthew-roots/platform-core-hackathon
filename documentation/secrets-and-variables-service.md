# Secrets Service

A comprehensive secrets and environment variables management service built with Encore.ts, providing secure storage, hierarchical precedence resolution, and Kubernetes secrets integration.

## Features

### 🏢 Multi-Organization Support

- Organization-level isolation with dedicated encryption keys
- Environment grouping within organizations
- Hierarchical data structure using Azure Table Storage

### 🔐 Security & Encryption

- AES-256-GCM encryption for all variable values
- Organization-specific encryption keys
- Local development mocking with configurable secrets via `secrets.local.cue`

### 📊 Variable Precedence & Scoping

- **Workspace-level**: Organization-wide defaults
- **Agent-level**: Environment-specific overrides
- **Flow-level**: Workflow-specific variables (highest precedence)
- Server-side variable reference resolution (e.g., `${OTHER_VAR}`)
- Circular dependency detection

### ☸️ Kubernetes Integration

- Automatic secret injection for workflow execution
- Database-backed TTL cleanup with CronJob scheduling (every 15 minutes)
- Persistent cleanup tracking across service restarts
- Local development with Azurite Table Service emulation

### 🚀 Local Development

- Complete offline functionality with JSON file storage
- Mock encryption using local keys
- Simulated Kubernetes secrets via file system

## Architecture

### Service Structure

```text
/services/secrets/
├── encore.service.ts           # Service definition
├── api.ts                     # REST API endpoints
├── secret-cleanup.cron.ts     # TTL cleanup CronJob
├── interfaces/                # TypeScript interfaces
│   ├── azure-table.interfaces.ts
│   ├── k8s-secrets.interfaces.ts
│   └── variable-resolution.interfaces.ts
├── utils/                     # Utility classes
│   ├── azure-table-client.utils.ts
│   ├── azure-encryption.utils.ts
│   ├── k8s-secrets-manager.utils.ts
│   └── variable-precedence.utils.ts
├── services/                  # Domain services
│   └── secrets.service.ts
└── tests/                     # Unit tests
    └── secrets.service.test.ts
```

### Data Models

#### Organizations

- **PartitionKey**: "ORG"
- **RowKey**: organizationId
- Stores encryption key references and metadata

#### Environments

- **PartitionKey**: organizationId
- **RowKey**: environmentId
- Environment-specific configuration

#### Variables

- **PartitionKey**: environmentId
- **RowKey**: "scope:key[:scopeId]"
- AES-256-GCM encrypted values with nonce

## API Endpoints

### Organization Management

- `POST /organizations` - Create organization
- `POST /organizations/:orgId/environments` - Create environment

### Variable Management

- `PUT /organizations/:orgId/environments/:envId/variables` - Create/update variable
- `GET /organizations/:orgId/environments/:envId/variables` - List variables

### Variable Resolution

- `POST /organizations/:orgId/resolve` - Resolve variables with precedence

### Kubernetes Secrets

- `POST /workflows/:workItemId/secrets` - Inject secrets
- `DELETE /workflows/:workItemId/secrets` - Cleanup secrets

### TTL Cleanup

- `POST /secrets/cleanupExpiredSecrets` - Manual TTL cleanup trigger (internal)

### Health & Status

- `GET /secrets/health` - Service health check

## Local Development Setup

The Secrets Service is designed for complete offline development with realistic cloud emulation. All data is persisted locally using Azurite Table Service, providing full Azure Table Storage compatibility, while encryption uses mock keys for development.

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

The Secrets Service automatically connects to the Table Service at `http://127.0.0.1:10002` for local development.

### 3. Configure Local Secrets

The service requires local secrets configuration. Create or update `.secrets.local.cue` in the `/services` directory:

```cue
// Secrets Service Configuration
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

- **organizations** - Organization entities with metadata
- **environments** - Environment definitions and configurations  
- **variables** - Encrypted variable storage with scoping
- **workitems** - Work item tracking and metadata
- **secretexpirations** - TTL cleanup tracking for expired secrets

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
- **Health Check**: `http://127.0.0.1:4000/secrets/health`

### 5. Verify Local Setup

Test the service is running correctly:

```bash
# Check service health
curl http://127.0.0.1:4000/secrets/health

# Expected response:
# {"status": "healthy", "timestamp": "...", "service": "secrets"}
```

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

1. **Create Organization & Environment:**

   ```bash
   # Create organization
   curl -X POST http://127.0.0.1:4000/organizations \
     -H "Content-Type: application/json" \
     -d '{"organizationId": "dev-org", "name": "Development Org", "createdBy": "developer"}'

   # Create environment
   curl -X POST http://127.0.0.1:4000/organizations/dev-org/environments \
     -H "Content-Type: application/json" \
     -d '{"environmentId": "local", "name": "Local Development", "createdBy": "developer"}'
   ```

2. **Manage Variables:**

   ```bash
   # Set a variable
   curl -X PUT http://127.0.0.1:4000/organizations/dev-org/environments/local/variables \
     -H "Content-Type: application/json" \
     -d '{"scope": "workspace", "key": "API_URL", "value": "http://localhost:3000", "createdBy": "developer"}'

   # List variables
   curl http://127.0.0.1:4000/organizations/dev-org/environments/local/variables
   ```

3. **Test Variable Resolution:**

   ```bash
   # Resolve variables with precedence
   curl -X POST http://127.0.0.1:4000/organizations/dev-org/resolve \
     -H "Content-Type: application/json" \
     -d '{"environmentId": "local", "scope": "runtime"}'
   ```

### 8. Debugging Local Development

**Check Local Files:**

```bash
# View organization data
cat /tmp/env-vars-table-storage/organizations.json | jq '.'

# View variables (encrypted)
cat /tmp/env-vars-table-storage/variables.json | jq '.'

# View K8s secrets
ls -la /tmp/env-vars-k8s-secrets/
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
   # Reset all local storage
   rm -rf /tmp/env-vars-table-storage /tmp/env-vars-k8s-secrets
   
   # Service will recreate directories on next startup
   ```

### 9. Development vs Production Differences

| Feature | Local Development | Production |
|---------|------------------|------------|
| **Storage** | Azurite Table Service | Azure Table Storage |
| **Encryption** | Mock keys (32-byte string) | Azure Key Vault |
| **K8s Secrets** | File simulation | Real Kubernetes API |
| **Authentication** | Mocked/bypassed | Full JWT validation |
| **Persistence** | File system | Cloud storage |
| **Monitoring** | Local logs only | Full observability stack |

### 10. Testing API Endpoints

Use the **Encore Development Dashboard** at `http://127.0.0.1:9400/[app-id]` for:

- Interactive API testing
- Request/response inspection
- Service topology visualization
- Real-time logging

Or use any HTTP client (curl, Postman, etc.) with the base URL `http://127.0.0.1:4000`.

## Usage Examples

### Create Organization & Environment

```typescript
// Create organization
const org = await createOrganization({
  organizationId: "acme-corp",
  name: "ACME Corporation",
  createdBy: "admin"
});

// Create environment
const env = await createEnvironment({
  organizationId: "acme-corp",
  environmentId: "production",
  name: "Production",
  createdBy: "admin"
});
```

### Manage Variables

```typescript
// Create workspace-level variable (organization default)
await upsertVariable({
  organizationId: "acme-corp",
  environmentId: "production",
  scope: "workspace",
  key: "API_BASE_URL",
  value: "https://api.acme.com",
  createdBy: "admin"
});

// Create agent-specific override
await upsertVariable({
  organizationId: "acme-corp",
  environmentId: "production",
  scope: "agent",
  key: "API_BASE_URL",
  value: "https://api-v2.acme.com",
  agentId: "data-processor",
  createdBy: "admin"
});
```

### Resolve Variables

```typescript
// Resolve with precedence (agent overrides workspace)
const response = await resolveVariables({
  organizationId: "acme-corp",
  environmentId: "production",
  scope: "runtime"
});

// Result: API_BASE_URL = "https://api-v2.acme.com" (agent override)
```

### Variable References

```typescript
// Create variables with references
await upsertVariable({
  organizationId: "acme-corp",
  environmentId: "production",
  scope: "workspace",
  key: "DATABASE_URL",
  value: "postgresql://user:pass@${DB_HOST}:5432/mydb",
  createdBy: "admin"
});

await upsertVariable({
  organizationId: "acme-corp",
  environmentId: "production",
  scope: "workspace",
  key: "DB_HOST",
  value: "db.acme.com",
  createdBy: "admin"
});

// Resolution resolves references:
// DATABASE_URL = "postgresql://user:pass@db.acme.com:5432/mydb"
```

### Kubernetes Secrets Injection

```typescript
// Inject secrets for workflow
const result = await injectWorkflowSecrets({
  workItemId: "workflow-12345",
  environmentId: "production",
  variables: {
    "API_KEY": "secret-key-value",
    "DATABASE_URL": "postgresql://..."
  }
});

// Secrets available in K8s as: workflow-12345
// Auto-cleanup after 1 hour TTL
```

### TTL Cleanup System

The service implements a robust database-backed TTL cleanup system for automatic secret lifecycle management.

#### Architecture Overview

The TTL cleanup system replaces traditional `setTimeout` approaches with a persistent, scalable solution:

- **Database Tracking**: All secret expirations tracked in Azure Table Storage
- **CronJob Execution**: Automated cleanup runs every 15 minutes via Encore CronJob
- **Multi-Instance Safe**: Atomic operations prevent race conditions
- **Restart Resilient**: Cleanup continues across service restarts
- **Audit Trail**: Complete tracking of cleanup attempts and failures

#### Implementation Details

**Secret Expiration Tracking**:

```typescript
interface SecretExpirationEntity {
  PartitionKey: string;    // "SECRET_EXPIRATION"
  RowKey: string;          // secretName
  WorkItemId: string;      // Associated workflow
  OrganizationId?: string; // Organization scope
  ExpirationTime: Date;    // When to cleanup
  CleanupCompleted: boolean; // Cleanup status
  CleanupAttempts: number;   // Retry tracking
  LastCleanupError?: string; // Error details
  CreatedAt: Date;         // Audit timestamp
  UpdatedAt: Date;         // Last modification
}
```

**Cleanup Process**:

1. **Expiration Registration**: When secrets are injected, expiration entries are created
2. **Scheduled Cleanup**: CronJob runs every 15 minutes to query expired secrets
3. **Atomic Processing**: Each secret processed individually with atomic status updates
4. **Local & K8s Cleanup**: Handles both JSON file cleanup (dev) and K8s API calls (prod)
5. **Error Handling**: Failed cleanups logged with retry counters for investigation

**CronJob Configuration**:

```typescript
export const secretCleanupJob = new CronJob("secret-cleanup", {
  title: "Clean up expired workflow secrets",
  every: "15m", // Runs every 15 minutes
  endpoint: cleanupExpiredSecrets,
});
```

#### Local Development TTL Cleanup

In local development mode, TTL cleanup:

- Tracks expiration in Azurite Table Storage
- Removes expired secret files from filesystem
- Simulates K8s cleanup operations
- Provides full audit trail in logs

#### Production Mode TTL Cleanup

In production environments, TTL cleanup:

- Uses Azure Table Storage for expiration tracking
- Integrates with Kubernetes API for secret deletion
- Provides metrics and monitoring hooks
- Handles retry logic for failed K8s operations

#### TTL Cleanup Monitoring

The cleanup system provides comprehensive logging:

```typescript
// Cleanup job results
{
  success: boolean,
  expiredCount: number,
  cleanedCount: number,
  failedCount: number,
  errors?: string[]
}
```

**Key Metrics Tracked**:

- Total expired secrets found per run
- Successful cleanup operations
- Failed cleanup attempts with error details
- Cleanup job execution duration
- Retry attempt counts per secret

#### Benefits Over setTimeout Approach

**Persistence**: Cleanup operations survive service restarts and deployments

**Scalability**: Multiple service instances can safely coordinate cleanup

**Reliability**: Database-backed tracking with atomic operations prevents race conditions  

**Observability**: Complete audit trail of cleanup operations and failures

**Maintainability**: Centralized cleanup logic with comprehensive error handling

## Security Considerations

### Encryption

- All variable values encrypted with AES-256-GCM
- Organization-specific encryption keys
- Nonce uniqueness for each encrypted value

### Access Control

- Service-level authentication required
- Organization isolation enforced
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

### Health Checks

- Service health endpoint
- Dependency status reporting
- Local vs. production mode detection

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
- Kubernetes cluster with secret management
- Organization encryption keys in Azure Key Vault

### Configuration

Production secrets (managed via Encore Cloud):

```text
SECRETSVC_AZURE_STORAGE_CONNECTION_STRING
SECRETSVC_K8S_WORKFLOW_NAMESPACE
SECRETSVC_AZURE_KEY_VAULT_URL
```

### Scaling Considerations

- Table Storage partitioning by organization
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
- Variable access policies
- Compliance reporting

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

- Check variable precedence order
- Verify variable key naming conventions
- Review circular dependency warnings in logs

#### Kubernetes Integration

- Verify namespace permissions
- Check secret TTL configuration
- Monitor secret cleanup processes

---

## Contributing

1. Follow existing code patterns and interfaces
2. Add comprehensive tests for new features
3. Update documentation for API changes
4. Ensure local development mocking works
5. Test both local and production scenarios
