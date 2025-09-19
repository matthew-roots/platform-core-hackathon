# Cosmos DB Seeder

The Cosmos DB seeder creates work items in Cosmos DB using consistent data from the PostgreSQL seeders. This ensures that organizations, projects, and users are consistent across both databases.

## Overview

The Cosmos seeder:

- ✅ Uses existing PostgreSQL organization, project, and user data for consistency
- ✅ Maintains the proper hierarchy: users belong to projects and organizations, projects to organizations, work items to projects
- ✅ Creates realistic work items with embedded project information (NoSQL optimized)
- ✅ Uses the atomic display ID allocation stored procedure
- ✅ Supports different data amounts based on environment (test/development/production)
- ✅ Includes proper error handling and logging

## Architecture

### Data Hierarchy

```
Organizations (PostgreSQL) 
├── Projects (PostgreSQL)
│   ├── Users (PostgreSQL via ProjectUser)
│   └── WorkItems (Cosmos DB)
│       ├── Embedded Project Info
│       ├── Embedded Status
│       ├── Tags Collection
│       └── Documents Collection
└── Users (PostgreSQL)
```

### Document Structure

Work items in Cosmos DB contain embedded data for optimal NoSQL performance:

```typescript
interface WorkItemDocument {
  organizationId: string;           // Partition key
  documentType: "Item";       // Document type discriminator
  displayId: number;          // Auto-allocated via stored procedure
  projectId: string;          // Reference to PostgreSQL project
  projectName: string;        // Embedded for easy querying
  status: {                   // Embedded status (no lookup needed)
    statusId: number;
    statusName: string;
  };
  tags: Array<TagInfo>;       // Embedded tags collection
  documents: Array<DocInfo>;  // Embedded documents collection
  // ... other fields
}
```

## Usage

### 1. Via Seed Orchestrator (Recommended)

The Cosmos seeder is automatically included in the main seed orchestrator:

```bash
# Seeds both PostgreSQL and Cosmos DB
encore exec -- npx tsx ./services/db/seed.ts
```

### 2. Standalone Cosmos Seeding

If you only want to seed Cosmos DB (requires existing PostgreSQL data):

```bash
# Using the dedicated script
encore exec -- npx tsx ./scripts/seedCosmosWithPostgresData.ts

# Or directly via the seeder
encore exec -- npx tsx ./db/seeders/cosmos-seeder.ts
```

### 3. Programmatic Usage

```typescript
import { CosmosSeeder, createSeedConfig } from './services/db/seeders';
import { PrismaClient } from './services/db/client/client';

const config = createSeedConfig();
const prisma = new PrismaClient();
const seeder = new CosmosSeeder(prisma, config);

await seeder.run();
```

## Environment Configuration

The seeder respects environment-based configuration:

| Environment | Items per Project | Description |
|-------------|------------------|-------------|
| `test` | 2 | Minimal data for reliable testing |
| `development`/`local` | 5 | Rich data for development |
| `production` | 0 | No test data generated |

## Data Consistency

The seeder ensures consistency by:

1. **Loading PostgreSQL Data First**: Reads existing organizations, projects, and users
2. **Respecting Project-User Relationships**: Only assigns users who are actually members of each project
3. **Using Same Faker Seed**: Ensures reproducible data generation across runs
4. **Proper Error Handling**: Gracefully handles missing PostgreSQL data

## Prerequisites

### 1. PostgreSQL Data

Ensure PostgreSQL has been seeded first:

```bash
encore exec -- npx tsx ./services/db/seed.ts
```

### 2. Cosmos DB Setup

- **Local Development**: Cosmos DB emulator running on `https://localhost:8081`
- **Production**: Azure Cosmos DB with proper authentication configured

### 3. Cosmos DB Initialization

Initialize containers and stored procedures:

```bash
encore exec -- npx tsx ./initCosmos.ts
```

## Troubleshooting

### Common Issues

#### 1. "No organizations found in PostgreSQL"

**Solution**: Run the PostgreSQL seeder first:

```bash
encore exec -- npx tsx ./services/db/seed.ts
```

#### 2. "ECONNREFUSED" - Cosmos DB Connection Failed

**Solutions**:

- **Local**: Start Cosmos DB emulator
- **Cloud**: Check Azure Cosmos DB accessibility and credentials
- **Environment**: Verify `ENVIRONMENT` variable is set correctly

#### 3. "Failed to allocate display ID"

**Solution**: Ensure Cosmos DB is initialized with the stored procedure:

```bash
encore exec -- npx tsx ./initCosmos.ts
```

#### 4. "Work item already exists (409)"

**Solution**: This is normal behavior - the seeder skips existing items gracefully

### Debugging

Enable detailed logging by checking the console output. The seeder provides comprehensive logging for:

- PostgreSQL data loading
- Work item creation progress
- Error details with context
- Sample data verification

## Integration with Testing

The Cosmos seeder is designed to work seamlessly with the testing infrastructure:

```typescript
// In tests, the seeder will create minimal data (2 items per project)
process.env.NODE_ENV = 'test';
const config = createSeedConfig();
// config.dataAmounts.projects = { min: 1, max: 2 }
// Items per project = 2
```

## Performance Considerations

- **Batch Operations**: The seeder creates items sequentially to respect display ID allocation
- **Partition Keys**: All work items use `organizationId` as partition key for optimal querying
- **Embedded Data**: Project and status information is embedded to avoid joins
- **Indexing**: Uses composite indexes for common query patterns

## Monitoring

The seeder provides detailed metrics:

- Total work items created
- Items per project/organization
- Success/failure rates
- Performance timing
- Sample data verification

Check the logs for complete seeding statistics and any warnings or errors.
