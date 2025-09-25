# Encore API Data Retrieval Endpoints

## Objective
Implement Encore.ts REST API endpoints for retrieving persisted entities, lifecycle data, and relationships with support for filtering, pagination, and nested includes.

## Context
These endpoints provide access to the persisted data using Encore's type-safe API patterns. They support complex queries, relationship traversal, and efficient data retrieval.

## Implementation Requirements

### 1. Create Item Retrieval Service
Create `services/persistence/items.controller.ts`:

```typescript
import { api } from "encore.dev/api";
import { db } from "../db/client";
import { Item, Document, Field, Prisma } from "@prisma/client";
import { z } from "zod";

// Request/Response DTOs
const GetItemParams = z.object({
  id: z.string().uuid(),
});

const ListItemsQuery = z.object({
  workflowId: z.string().optional(),
  executionId: z.string().optional(),
  status: z.string().optional(),
  createdAfter: z.string().datetime().optional(),
  createdBefore: z.string().datetime().optional(),
  page: z.number().min(1).default(1),
  limit: z.number().min(1).max(100).default(20),
  includeDocuments: z.boolean().default(false),
  includeFields: z.boolean().default(false),
  sortBy: z.enum(["createdAt", "updatedAt", "id"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

interface ItemWithRelations extends Item {
  documents?: Document[];
  fields?: Field[];
  _count?: {
    documents: number;
    fields: number;
  };
}

interface ItemListResponse {
  items: ItemWithRelations[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Get single item with relations
export const getItem = api(
  {
    method: "GET",
    path: "/api/items/:id",
    expose: true,
    auth: true,
  },
  async (params: z.infer<typeof GetItemParams>): Promise<ItemWithRelations> => {
    const { id } = GetItemParams.parse(params);
    
    const item = await db.item.findUnique({
      where: { id },
      include: {
        documents: {
          include: {
            fields: true,
          },
        },
        fields: true,
        _count: {
          select: {
            documents: true,
            fields: true,
          },
        },
      },
    });
    
    if (!item) {
      throw new Error(`Item not found: ${id}`);
    }
    
    return item;
  }
);

// List items with filtering
export const listItems = api(
  {
    method: "GET",
    path: "/api/items",
    expose: true,
    auth: true,
  },
  async (query: z.infer<typeof ListItemsQuery>): Promise<ItemListResponse> => {
    const params = ListItemsQuery.parse(query);
    
    // Build where clause
    const where: Prisma.ItemWhereInput = {};
    
    if (params.workflowId) {
      where.workflowId = params.workflowId;
    }
    
    if (params.executionId) {
      where.executionId = params.executionId;
    }
    
    if (params.status) {
      where.metadata = {
        path: ["status"],
        equals: params.status,
      };
    }
    
    if (params.createdAfter || params.createdBefore) {
      where.createdAt = {};
      if (params.createdAfter) {
        where.createdAt.gte = new Date(params.createdAfter);
      }
      if (params.createdBefore) {
        where.createdAt.lte = new Date(params.createdBefore);
      }
    }
    
    // Build include clause
    const include: Prisma.ItemInclude = {
      _count: {
        select: {
          documents: true,
          fields: true,
        },
      },
    };
    
    if (params.includeDocuments) {
      include.documents = {
        include: {
          fields: params.includeFields,
        },
      };
    }
    
    if (params.includeFields) {
      include.fields = true;
    }
    
    // Execute queries
    const [items, total] = await Promise.all([
      db.item.findMany({
        where,
        include,
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        orderBy: {
          [params.sortBy]: params.sortOrder,
        },
      }),
      db.item.count({ where }),
    ]);
    
    return {
      items,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  }
);

// Update item
export const updateItem = api(
  {
    method: "PUT",
    path: "/api/items/:id",
    expose: true,
    auth: true,
  },
  async (params: { id: string; data: any; metadata?: any }): Promise<Item> => {
    const { id, data, metadata } = params;
    
    return await db.item.update({
      where: { id },
      data: {
        data,
        metadata,
        updatedAt: new Date(),
      },
    });
  }
);

// Get item fields
export const getItemFields = api(
  {
    method: "GET",
    path: "/api/items/:id/fields",
    expose: true,
    auth: true,
  },
  async (params: { id: string }): Promise<Field[]> => {
    const { id } = params;
    
    return await db.field.findMany({
      where: { itemId: id },
      orderBy: { createdAt: "desc" },
    });
  }
);

// Get item documents
export const getItemDocuments = api(
  {
    method: "GET",
    path: "/api/items/:id/documents",
    expose: true,
    auth: true,
  },
  async (params: { id: string; includeFields?: boolean }): Promise<Document[]> => {
    const { id, includeFields = false } = params;
    
    return await db.document.findMany({
      where: { itemId: id },
      include: {
        fields: includeFields,
      },
      orderBy: { createdAt: "desc" },
    });
  }
);
```

### 2. Create Workflow Execution Service
Create `services/persistence/executions.controller.ts`:

```typescript
import { api } from "encore.dev/api";
import { db } from "../db/client";
import { FlowExecution, StepExecution, Prisma } from "@prisma/client";
import { z } from "zod";

// DTOs
const ListExecutionsQuery = z.object({
  workflowId: z.string().optional(),
  flowId: z.string().optional(),
  status: z.enum(["PENDING", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"]).optional(),
  startedAfter: z.string().datetime().optional(),
  startedBefore: z.string().datetime().optional(),
  includeSteps: z.boolean().default(false),
  page: z.number().min(1).default(1),
  limit: z.number().min(1).max(100).default(20),
});

interface ExecutionWithSteps extends FlowExecution {
  stepExecutions?: StepExecution[];
  _count?: {
    stepExecutions: number;
  };
}

interface ExecutionListResponse {
  executions: ExecutionWithSteps[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalCompleted: number;
    totalFailed: number;
    totalRunning: number;
    avgDurationMs: number;
  };
}

// Get workflow execution history
export const getWorkflowExecutions = api(
  {
    method: "GET",
    path: "/api/workflows/:workflowId/executions",
    expose: true,
    auth: true,
  },
  async (params: { workflowId: string } & z.infer<typeof ListExecutionsQuery>): Promise<ExecutionListResponse> => {
    const { workflowId, ...queryParams } = params;
    const query = ListExecutionsQuery.parse(queryParams);
    
    // Build where clause
    const where: Prisma.FlowExecutionWhereInput = {
      workflowId,
    };
    
    if (query.flowId) {
      where.flowId = query.flowId;
    }
    
    if (query.status) {
      where.status = query.status;
    }
    
    if (query.startedAfter || query.startedBefore) {
      where.startedAt = {};
      if (query.startedAfter) {
        where.startedAt.gte = new Date(query.startedAfter);
      }
      if (query.startedBefore) {
        where.startedAt.lte = new Date(query.startedBefore);
      }
    }
    
    // Build include
    const include: Prisma.FlowExecutionInclude = {
      _count: {
        select: {
          stepExecutions: true,
        },
      },
    };
    
    if (query.includeSteps) {
      include.stepExecutions = {
        orderBy: { startedAt: "asc" },
      };
    }
    
    // Execute queries
    const [executions, total, summary] = await Promise.all([
      db.flowExecution.findMany({
        where,
        include,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { startedAt: "desc" },
      }),
      db.flowExecution.count({ where }),
      db.flowExecution.aggregate({
        where,
        _count: true,
        _avg: {
          durationMs: true,
        },
      }),
    ]);
    
    // Get status counts
    const statusCounts = await db.flowExecution.groupBy({
      by: ["status"],
      where,
      _count: true,
    });
    
    const statusMap = statusCounts.reduce((acc, curr) => {
      acc[curr.status] = curr._count;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      executions,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
      summary: {
        totalCompleted: statusMap.COMPLETED || 0,
        totalFailed: statusMap.FAILED || 0,
        totalRunning: statusMap.RUNNING || 0,
        avgDurationMs: summary._avg.durationMs || 0,
      },
    };
  }
);

// Get single execution with full details
export const getExecution = api(
  {
    method: "GET",
    path: "/api/executions/:id",
    expose: true,
    auth: true,
  },
  async (params: { id: string }): Promise<ExecutionWithSteps> => {
    const { id } = params;
    
    const execution = await db.flowExecution.findUnique({
      where: { id },
      include: {
        stepExecutions: {
          orderBy: { startedAt: "asc" },
        },
        flow: true,
        _count: {
          select: {
            stepExecutions: true,
          },
        },
      },
    });
    
    if (!execution) {
      throw new Error(`Execution not found: ${id}`);
    }
    
    return execution;
  }
);

// Get step executions
export const getStepExecutions = api(
  {
    method: "GET",
    path: "/api/steps/:stepId/executions",
    expose: true,
    auth: true,
  },
  async (params: { 
    stepId: string;
    status?: string;
    limit?: number;
  }): Promise<StepExecution[]> => {
    const { stepId, status, limit = 20 } = params;
    
    const where: Prisma.StepExecutionWhereInput = {
      stepId,
    };
    
    if (status) {
      where.status = status as any;
    }
    
    return await db.stepExecution.findMany({
      where,
      take: limit,
      orderBy: { startedAt: "desc" },
      include: {
        step: true,
      },
    });
  }
);

// Get execution timeline
export const getExecutionTimeline = api(
  {
    method: "GET",
    path: "/api/executions/:id/timeline",
    expose: true,
    auth: true,
  },
  async (params: { id: string }): Promise<any> => {
    const { id } = params;
    
    const execution = await db.flowExecution.findUnique({
      where: { id },
      include: {
        stepExecutions: {
          orderBy: { startedAt: "asc" },
          include: {
            step: true,
          },
        },
      },
    });
    
    if (!execution) {
      throw new Error(`Execution not found: ${id}`);
    }
    
    // Build timeline events
    const events = [];
    
    // Add workflow start
    events.push({
      type: "workflow_start",
      timestamp: execution.startedAt,
      data: {
        workflowId: execution.workflowId,
        executionId: execution.id,
      },
    });
    
    // Add step events
    for (const step of execution.stepExecutions) {
      events.push({
        type: "step_start",
        timestamp: step.startedAt,
        data: {
          stepId: step.stepId,
          stepName: step.step.name,
          attempt: step.attempt,
        },
      });
      
      if (step.completedAt) {
        events.push({
          type: "step_complete",
          timestamp: step.completedAt,
          data: {
            stepId: step.stepId,
            stepName: step.step.name,
            status: step.status,
            durationMs: step.durationMs,
          },
        });
      }
    }
    
    // Add workflow end
    if (execution.completedAt) {
      events.push({
        type: "workflow_complete",
        timestamp: execution.completedAt,
        data: {
          workflowId: execution.workflowId,
          executionId: execution.id,
          status: execution.status,
          durationMs: execution.durationMs,
        },
      });
    }
    
    // Sort by timestamp
    events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    
    return {
      execution,
      timeline: events,
      summary: {
        totalSteps: execution.stepExecutions.length,
        completedSteps: execution.stepExecutions.filter(s => s.status === "COMPLETED").length,
        failedSteps: execution.stepExecutions.filter(s => s.status === "FAILED").length,
        totalDurationMs: execution.durationMs,
      },
    };
  }
);
```

### 3. Create Relationship Navigation Service
Create `services/persistence/relationships.controller.ts`:

```typescript
import { api } from "encore.dev/api";
import { db } from "../db/client";
import { z } from "zod";

// Get all related entities
export const getRelatedEntities = api(
  {
    method: "GET",
    path: "/api/entities/:type/:id/related",
    expose: true,
    auth: true,
  },
  async (params: { 
    type: "item" | "document" | "field";
    id: string;
    includeType?: string;
  }): Promise<any> => {
    const { type, id, includeType } = params;
    
    const result: any = {};
    
    if (type === "item") {
      const item = await db.item.findUnique({
        where: { id },
        include: {
          documents: includeType === "document" || !includeType,
          fields: includeType === "field" || !includeType,
        },
      });
      
      if (!item) {
        throw new Error(`Item not found: ${id}`);
      }
      
      result.entity = item;
      result.relatedDocuments = item.documents || [];
      result.relatedFields = item.fields || [];
      
    } else if (type === "document") {
      const document = await db.document.findUnique({
        where: { id },
        include: {
          item: includeType === "item" || !includeType,
          fields: includeType === "field" || !includeType,
        },
      });
      
      if (!document) {
        throw new Error(`Document not found: ${id}`);
      }
      
      result.entity = document;
      result.parentItem = document.item;
      result.relatedFields = document.fields || [];
      
    } else if (type === "field") {
      const field = await db.field.findUnique({
        where: { id },
        include: {
          item: includeType === "item" || !includeType,
          document: includeType === "document" || !includeType,
        },
      });
      
      if (!field) {
        throw new Error(`Field not found: ${id}`);
      }
      
      result.entity = field;
      result.parentItem = field.item;
      result.parentDocument = field.document;
    }
    
    return result;
  }
);

// Get entity hierarchy
export const getEntityHierarchy = api(
  {
    method: "GET",
    path: "/api/entities/:type/:id/hierarchy",
    expose: true,
    auth: true,
  },
  async (params: { type: string; id: string }): Promise<any> => {
    const { type, id } = params;
    
    // Build hierarchy tree
    const hierarchy: any = {
      type,
      id,
      children: [],
    };
    
    if (type === "item") {
      const item = await db.item.findUnique({
        where: { id },
        include: {
          documents: {
            include: {
              fields: true,
            },
          },
          fields: true,
        },
      });
      
      if (!item) {
        throw new Error(`Item not found: ${id}`);
      }
      
      hierarchy.data = item;
      hierarchy.children = [
        ...item.documents.map(doc => ({
          type: "document",
          id: doc.id,
          data: doc,
          children: doc.fields.map(field => ({
            type: "field",
            id: field.id,
            data: field,
            children: [],
          })),
        })),
        ...item.fields.map(field => ({
          type: "field",
          id: field.id,
          data: field,
          children: [],
        })),
      ];
    }
    
    return hierarchy;
  }
);

// Search across all entity types
export const searchEntities = api(
  {
    method: "GET",
    path: "/api/entities/search",
    expose: true,
    auth: true,
  },
  async (query: { 
    q: string;
    types?: string[];
    limit?: number;
  }): Promise<any> => {
    const { q, types = ["item", "document", "field"], limit = 20 } = query;
    
    const results: any = {};
    
    // Search items
    if (types.includes("item")) {
      results.items = await db.item.findMany({
        where: {
          OR: [
            { id: { contains: q } },
            { data: { path: [], string_contains: q } },
            { metadata: { path: [], string_contains: q } },
          ],
        },
        take: limit,
      });
    }
    
    // Search documents
    if (types.includes("document")) {
      results.documents = await db.document.findMany({
        where: {
          OR: [
            { id: { contains: q } },
            { data: { path: [], string_contains: q } },
            { metadata: { path: [], string_contains: q } },
          ],
        },
        take: limit,
      });
    }
    
    // Search fields
    if (types.includes("field")) {
      results.fields = await db.field.findMany({
        where: {
          OR: [
            { id: { contains: q } },
            { key: { contains: q } },
            { value: { path: [], string_contains: q } },
          ],
        },
        take: limit,
      });
    }
    
    return {
      query: q,
      results,
      total: (results.items?.length || 0) + 
             (results.documents?.length || 0) + 
             (results.fields?.length || 0),
    };
  }
);
```

## Acceptance Criteria

1. **Item Endpoints**
   - [ ] GET /api/items/:id retrieves single item with relations
   - [ ] GET /api/items lists items with filtering and pagination
   - [ ] PUT /api/items/:id updates item data
   - [ ] Supports nested includes for documents and fields

2. **Execution Endpoints**
   - [ ] GET /api/workflows/:id/executions returns execution history
   - [ ] GET /api/executions/:id returns single execution details
   - [ ] GET /api/steps/:id/executions returns step execution history
   - [ ] GET /api/executions/:id/timeline returns execution timeline

3. **Relationship Navigation**
   - [ ] GET /api/entities/:type/:id/related returns related entities
   - [ ] GET /api/entities/:type/:id/hierarchy returns entity hierarchy
   - [ ] Supports all entity types (item, document, field)
   - [ ] Efficient query performance with proper indexes

4. **Search & Filtering**
   - [ ] Search across multiple entity types
   - [ ] Filter by workflow, execution, status, dates
   - [ ] Pagination with total counts
   - [ ] Sort by multiple fields

## Testing Requirements

1. **Unit Tests**
   ```typescript
   describe("Item Endpoints", () => {
     test("should retrieve item with nested relations", async () => {
       const item = await getItem({ id: "test-id" });
       expect(item.documents).toBeDefined();
       expect(item.fields).toBeDefined();
     });
     
     test("should filter items by workflow", async () => {
       const result = await listItems({ 
         workflowId: "workflow-123",
         includeDocuments: true,
       });
       expect(result.items).toHaveLength(greaterThan(0));
     });
   });
   ```

2. **Integration Tests**
   - Test with real database
   - Verify query performance
   - Test pagination edge cases
   - Test error handling

3. **Performance Tests**
   - Load test with 100k+ entities
   - Measure query response times
   - Test concurrent requests
   - Verify index usage

## Dependencies
- Encore.ts for API framework
- Prisma for database access
- Zod for validation
- TypeScript for type safety

## Notes
- All endpoints use Encore's auth middleware
- Responses follow JSON API format
- Proper error handling with status codes
- Optimized queries with selective includes