// filepath: /Volumes/Code/platform-core/src/db/seeders/README.md

# Database Seeders

This directory contains a modular, environment-aware database seeding system.

## Overview

The seeding system is organized into:

- **Configuration**: Environment-specific configuration
- **Base Seeder**: Abstract base class for all seeders
- **Individual Seeders**: One seeder per entity type
- **Orchestrator**: Coordinates seeder execution
- **Main Script**: CLI interface for seeding operations

## Environment Support

The system supports different environments with appropriate data:

- **Production**: Only base/required data (permissions, default user, base identity provider)
- **Test**: Limited, predictable test data for reliable testing
- **Development/Local**: Rich test data for development work

## Key Features

### Idempotent Base Data
Base data seeding is idempotent - running it multiple times won't create duplicates. This includes:
- Default system user
- Base identity provider (Roots)
- All permissions (generated from entities)
- Base roles (ROOTS_INTERNAL_ADMIN, ADMIN, ANNOTATOR)

### Environment Detection
The system automatically detects the environment using:
1. Encore metadata (`appMeta().environment.type`)
2. NODE_ENV environment variable
3. Falls back to 'development'

### Dependency Management
Seeders run in the correct order based on foreign key dependencies:
1. Identity Providers
2. Permissions
3. Users
4. Tenants
5. Roles
6. Projects
7. API Keys
8. User-Tenant relationships

## Usage

### Command Line Interface

```bash
# Seed with auto-detected environment
encore exec -- npx tsx ./src/db/seed-new.ts

# Seed specific environment
encore exec -- npx tsx ./src/db/seed-new.ts development
encore exec -- npx tsx ./src/db/seed-new.ts test
encore exec -- npx tsx ./src/db/seed-new.ts production

# Reset database (clear + seed)
encore exec -- npx tsx ./src/db/seed-new.ts reset development

# Clear all seeded data
encore exec -- npx tsx ./src/db/seed-new.ts clear

# Show help
encore exec -- npx tsx ./src/db/seed-new.ts help
```

### Package.json Scripts

Update your package.json scripts:

```json
{
  "scripts": {
    "db:seed": "encore exec -- npx tsx ./src/db/seed-new.ts",
    "db:seed:test": "encore exec -- npx tsx ./src/db/seed-new.ts test",
    "db:seed:prod": "encore exec -- npx tsx ./src/db/seed-new.ts production",
    "db:seed:reset": "encore exec -- npx tsx ./src/db/seed-new.ts reset",
    "db:seed:clear": "encore exec -- npx tsx ./src/db/seed-new.ts clear"
  }
}
```

## Configuration

Environment-specific configuration is in `config.ts`:

```typescript
export interface SeedConfig {
  environment: Environment;
  generateTestData: boolean;
  dataAmounts: {
    users: number;
    identityProviders: number;
    tenants: number;
    projects: { min: number; max: number };
    apiKeys: number;
    maxPermissionsPerUser: number;
    maxRolesPerTenant: number;
  };
  defaults: {
    defaultUserId: string;
    fakerSeed: number;
  };
}
```

## Creating New Seeders

1. Extend `BaseSeeder`
2. Implement `seedBaseData()` for required/base data
3. Implement `seedTestData()` for optional development data
4. Add to orchestrator in correct dependency order

Example:

```typescript
export class MyEntitySeeder extends BaseSeeder {
  get name(): string {
    return "MyEntity";
  }

  async seedBaseData(): Promise<MyEntity[]> {
    // Idempotent base data creation
    const baseEntity = await this.upsertBaseData(
      this.prisma.myEntity,
      { /* base data */ },
      { id: "base-id" }
    );
    return [baseEntity];
  }

  async seedTestData(): Promise<MyEntity[]> {
    // Test data creation (not idempotent)
    const { myEntities: count } = this.config.dataAmounts;
    const entities = [];
    
    for (let i = 0; i < count; i++) {
      const entity = await this.prisma.myEntity.create({
        data: {
          // test data
          ...this.created(),
          ...this.updated(),
          ...this.deleted(),
        },
      });
      entities.push(entity);
    }
    
    return entities;
  }
}
```

## Logging

The system provides comprehensive logging:
- Environment detection
- Seeder execution progress
- Error details
- Summary statistics

All logs include component tags for easy filtering.

## Error Handling

- Individual seeder failures are logged but don't stop the process
- Database connection errors stop execution
- Detailed error context for debugging
- Graceful cleanup with `prisma.$disconnect()`

## Best Practices

1. **Base data should be idempotent** - Use `upsertBaseData()` or check existence
2. **Test data can be non-idempotent** - Use direct `create()` calls
3. **Use consistent faker seed** - Ensures reproducible test data
4. **Handle foreign key dependencies** - Set related data via seeder methods
5. **Log important operations** - Especially API key generation with masked values
6. **Use probability-based deletion** - Make some test records "deleted"
7. **Validate configuration** - Ensure data amounts make sense for environment
