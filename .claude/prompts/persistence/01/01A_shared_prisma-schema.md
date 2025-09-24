# Prisma Schema Updates for Persistence Layer

## Objective
Implement comprehensive Prisma schema changes in the shared directory to support automatic lifecycle tracking and entity persistence for workflows, including Item, Document, Field, Artifact, and Checkpoint models.

## Context
The persistence layer requires database models to track workflow executions, store extracted entities, manage artifacts, and support checkpointing. These models must integrate with existing Flow, FlowExecution, and StepExecution tables while maintaining referential integrity.

## Implementation Requirements

### 1. Schema Updates
Update `shared/schema.prisma` with the following models:

```prisma
// ============= ENTITY MODELS =============

model Item {
  id              String    @id @default(uuid())
  tenantId        String
  flowExecutionId String
  stepExecutionId String?
  
  // Item metadata
  externalId      String?   // External reference ID
  type            String    // Item type (invoice, order, document, etc.)
  status          String    @default("pending")
  
  // Content
  data            Json      // Full item data
  metadata        Json?     // Additional metadata
  
  // Timestamps
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
  processedAt     DateTime?
  
  // Relations
  tenant          Tenant           @relation(fields: [tenantId], references: [id])
  flowExecution   FlowExecution    @relation(fields: [flowExecutionId], references: [id])
  stepExecution   StepExecution?   @relation(fields: [stepExecutionId], references: [id])
  documents       Document[]
  artifacts       Artifact[]
  
  @@unique([tenantId, externalId])
  @@index([tenantId, type, status])
  @@index([flowExecutionId])
  @@index([stepExecutionId])
  @@index([createdAt])
  @@index([status, processedAt])
}

model Document {
  id              String    @id @default(uuid())
  itemId          String
  tenantId        String
  flowExecutionId String
  stepExecutionId String?
  
  // Document metadata
  externalId      String?
  type            String    // Document type (pdf, image, text, etc.)
  name            String
  mimeType        String?
  size            BigInt?
  
  // Content references
  storageUri      String?   // Blob storage URI
  content         Text?     // Inline content for small documents
  
  // Processing status
  status          String    @default("pending")
  pageCount       Int?
  language        String?
  
  // Timestamps
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
  processedAt     DateTime?
  
  // Relations
  item            Item             @relation(fields: [itemId], references: [id], onDelete: Cascade)
  tenant          Tenant           @relation(fields: [tenantId], references: [id])
  flowExecution   FlowExecution    @relation(fields: [flowExecutionId], references: [id])
  stepExecution   StepExecution?   @relation(fields: [stepExecutionId], references: [id])
  fields          Field[]
  artifacts       Artifact[]
  
  @@unique([itemId, externalId])
  @@index([itemId, type])
  @@index([tenantId, status])
  @@index([flowExecutionId])
  @@index([createdAt])
}

model Field {
  id              String    @id @default(uuid())
  documentId      String
  itemId          String
  tenantId        String
  
  // Field metadata
  key             String    // Field name/key
  type            String    // Field type (string, number, date, etc.)
  value           Json      // Extracted value
  
  // Extraction metadata
  confidence      Float?    // Extraction confidence score
  boundingBox     Json?     // Location in document
  pageNumber      Int?
  
  // Validation
  isValid         Boolean   @default(true)
  validationError String?
  
  // Timestamps
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
  extractedAt     DateTime?
  validatedAt     DateTime?
  
  // Relations
  document        Document         @relation(fields: [documentId], references: [id], onDelete: Cascade)
  tenant          Tenant           @relation(fields: [tenantId], references: [id])
  
  @@unique([documentId, key])
  @@index([itemId])
  @@index([documentId, type])
  @@index([key, value(ops: JsonbPathOps)])
  @@index([tenantId, key])
}

// ============= ARTIFACT STORAGE =============

model Artifact {
  id              String    @id @default(uuid())
  tenantId        String
  
  // Reference to source
  itemId          String?
  documentId      String?
  flowExecutionId String?
  stepExecutionId String?
  
  // Storage metadata
  type            String    // artifact type (image, json, binary, etc.)
  storageType     String    // storage backend (blob, s3, gcs, etc.)
  uri             String    // Storage URI
  size            BigInt
  checksum        String    // SHA256 hash
  
  // Metadata
  metadata        Json?
  mimeType        String?
  encoding        String?
  
  // Lifecycle
  createdAt       DateTime  @default(now())
  expiresAt       DateTime?
  accessedAt      DateTime?
  accessCount     Int       @default(0)
  
  // Relations
  tenant          Tenant           @relation(fields: [tenantId], references: [id])
  item            Item?            @relation(fields: [itemId], references: [id], onDelete: Cascade)
  document        Document?        @relation(fields: [documentId], references: [id], onDelete: Cascade)
  flowExecution   FlowExecution?   @relation(fields: [flowExecutionId], references: [id])
  stepExecution   StepExecution?   @relation(fields: [stepExecutionId], references: [id])
  
  @@index([tenantId, type])
  @@index([uri])
  @@index([flowExecutionId])
  @@index([createdAt])
  @@index([expiresAt])
}

// ============= CHECKPOINT MANAGEMENT =============

model Checkpoint {
  id              String    @id @default(uuid())
  flowExecutionId String
  stepExecutionId String?
  
  // Checkpoint metadata
  runId           String    // Temporal run ID
  sequenceNumber  Int       // Checkpoint sequence
  
  // State storage
  state           Json      // Workflow state at checkpoint
  artifactIds     String[]  // Associated artifact IDs
  
  // Metadata
  metadata        Json?
  isRestorePoint  Boolean   @default(false)
  
  // Timestamps
  createdAt       DateTime  @default(now())
  restoredAt      DateTime?
  
  // Relations
  flowExecution   FlowExecution    @relation(fields: [flowExecutionId], references: [id])
  stepExecution   StepExecution?   @relation(fields: [stepExecutionId], references: [id])
  
  @@unique([flowExecutionId, sequenceNumber])
  @@index([runId])
  @@index([flowExecutionId, createdAt])
  @@index([isRestorePoint, createdAt])
}

// ============= LIFECYCLE TRACKING ENHANCEMENTS =============

// Add to existing FlowExecution model
model FlowExecution {
  // ... existing fields ...
  
  // Lifecycle tracking
  startedAt       DateTime?
  completedAt     DateTime?
  failedAt        DateTime?
  duration        Int?      // Duration in milliseconds
  
  // Execution metadata
  input           Json?
  output          Json?
  error           Json?
  
  // Metrics
  stepCount       Int       @default(0)
  completedSteps  Int       @default(0)
  failedSteps     Int       @default(0)
  retryCount      Int       @default(0)
  
  // Relations (add to existing)
  items           Item[]
  documents       Document[]
  artifacts       Artifact[]
  checkpoints     Checkpoint[]
}

// Add to existing StepExecution model
model StepExecution {
  // ... existing fields ...
  
  // Lifecycle tracking
  startedAt       DateTime?
  completedAt     DateTime?
  failedAt        DateTime?
  duration        Int?      // Duration in milliseconds
  
  // Execution metadata
  activityType    String?
  input           Json?
  output          Json?
  error           Json?
  
  // Retry tracking
  attempt         Int       @default(1)
  maxAttempts     Int?
  retryPolicy     Json?
  
  // Relations (add to existing)
  items           Item[]
  documents       Document[]
  artifacts       Artifact[]
  checkpoints     Checkpoint[]
}

// ============= INDEXES FOR PERFORMANCE =============

// Additional composite indexes for common queries
@@index([tenantId, type, status, createdAt]) on Item
@@index([tenantId, status, processedAt]) on Document
@@index([tenantId, key, type]) on Field
@@index([flowExecutionId, stepExecutionId, createdAt]) on Item
@@index([flowExecutionId, stepExecutionId, createdAt]) on Document
```

### 2. Migration Generation
After updating the schema:

```bash
# Generate migration
npx prisma migrate dev --name add_persistence_layer

# Verify migration script
cat prisma/migrations/*/migration.sql

# Apply to production (when ready)
npx prisma migrate deploy
```

### 3. Seed Data for Testing
Create `shared/seed/persistence.ts`:

```typescript
import { PrismaClient } from '@prisma/client';
import { faker } from '@faker-js/faker';

const prisma = new PrismaClient();

export async function seedPersistenceData(tenantId: string, flowId: string) {
  // Create sample flow execution
  const flowExecution = await prisma.flowExecution.create({
    data: {
      flowId,
      tenantId,
      status: 'running',
      startedAt: new Date(),
      stepCount: 5,
      input: { source: 'test' },
    },
  });

  // Create sample items
  const items = await Promise.all(
    Array.from({ length: 10 }).map(() =>
      prisma.item.create({
        data: {
          tenantId,
          flowExecutionId: flowExecution.id,
          externalId: faker.string.uuid(),
          type: faker.helpers.arrayElement(['invoice', 'order', 'contract']),
          status: faker.helpers.arrayElement(['pending', 'processing', 'completed']),
          data: {
            amount: faker.number.float({ min: 100, max: 10000 }),
            date: faker.date.recent(),
          },
        },
      })
    )
  );

  // Create documents for each item
  for (const item of items) {
    const docs = await Promise.all(
      Array.from({ length: faker.number.int({ min: 1, max: 3 }) }).map(() =>
        prisma.document.create({
          data: {
            itemId: item.id,
            tenantId,
            flowExecutionId: flowExecution.id,
            type: faker.helpers.arrayElement(['pdf', 'image', 'text']),
            name: faker.system.fileName(),
            mimeType: faker.system.mimeType(),
            size: BigInt(faker.number.int({ min: 1000, max: 10000000 })),
            status: 'completed',
          },
        })
      )
    );

    // Create fields for each document
    for (const doc of docs) {
      await Promise.all(
        Array.from({ length: faker.number.int({ min: 3, max: 10 }) }).map(() =>
          prisma.field.create({
            data: {
              documentId: doc.id,
              itemId: item.id,
              tenantId,
              key: faker.helpers.arrayElement(['date', 'amount', 'vendor', 'invoice_number']),
              type: faker.helpers.arrayElement(['string', 'number', 'date']),
              value: faker.lorem.word(),
              confidence: faker.number.float({ min: 0.7, max: 1.0 }),
            },
          })
        )
      );
    }
  }

  return { flowExecution, items };
}
```

## Acceptance Criteria

1. **Schema Implementation**
   - [ ] All entity models added (Item, Document, Field)
   - [ ] Artifact storage model implemented
   - [ ] Checkpoint model configured
   - [ ] FlowExecution and StepExecution enhanced with lifecycle fields
   - [ ] All foreign key relations properly configured

2. **Index Optimization**
   - [ ] Primary indexes on all ID fields
   - [ ] Composite indexes for common query patterns
   - [ ] JSONB indexes for JSON fields
   - [ ] Unique constraints where appropriate

3. **Migration Success**
   - [ ] Migration runs without errors
   - [ ] All tables created in PostgreSQL
   - [ ] Indexes visible in database
   - [ ] Foreign key constraints enforced
   - [ ] Cascade deletes configured correctly

4. **Type Generation**
   - [ ] Prisma client regenerated with new types
   - [ ] TypeScript types available for all models
   - [ ] No type errors in existing code
   - [ ] Seed data functions working

## Testing Requirements

1. **Schema Validation Test**
   ```bash
   # Validate schema syntax
   npx prisma validate
   
   # Format schema
   npx prisma format
   
   # Generate client
   npx prisma generate
   ```

2. **Migration Test**
   ```bash
   # Test on fresh database
   npx prisma migrate reset --force
   npx prisma migrate dev
   npx prisma db seed
   ```

3. **Query Performance Test**
   ```typescript
   // Test common query patterns
   async function testQueryPerformance() {
     // Items by tenant and type
     const items = await prisma.item.findMany({
       where: { tenantId: 'test', type: 'invoice' },
       include: { documents: { include: { fields: true } } },
     });
     
     // Documents with fields
     const docs = await prisma.document.findMany({
       where: { status: 'completed' },
       include: { fields: true },
     });
     
     // Checkpoints by flow
     const checkpoints = await prisma.checkpoint.findMany({
       where: { flowExecutionId: 'test' },
       orderBy: { sequenceNumber: 'desc' },
     });
   }
   ```

4. **Relationship Test**
   - Insert nested Item->Document->Field data
   - Verify cascade deletes work correctly
   - Test unique constraints
   - Verify referential integrity

## Dependencies
- PostgreSQL 14+ for JSONB performance
- Prisma 5.x for schema management
- Existing Flow, FlowExecution, StepExecution models
- Tenant model for multi-tenancy

## Notes
- Consider partitioning Item and Document tables by createdAt for scale
- Implement data retention policies (archive after 90 days)
- Monitor table growth and implement appropriate vacuuming
- Add read replicas for query performance at scale
- Consider using TimescaleDB for time-series lifecycle data