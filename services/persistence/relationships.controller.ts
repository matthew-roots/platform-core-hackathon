import { api } from "encore.dev/api";
import { APIError } from "encore.dev/api";
import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { prisma } from "@/db/connection";
import { IsUUID } from "../types/validations";
import type { SingleResponse, PaginatedListResponse } from "../../types/responses";

// Request/Response Interfaces
interface GetRelatedEntitiesParams {
  entityType: string; // Changed from 'type' to avoid path param issues
  id: string & IsUUID;
  relationTypes?: Query<string>;
  include?: Query<string>;
  page?: Query<number & Min<1> & Max<100>>;
  limit?: Query<number & Min<1> & Max<250>>;
}

interface GetEntityHierarchyParams {
  entityType: string; // Changed from 'type' to avoid path param issues  
  id: string & IsUUID;
  depth?: Query<number & Min<1> & Max<10>>;
  direction?: Query<"up" | "down" | "both">;
}

interface SearchEntitiesParams {
  query: Query<string>;
  types?: Query<string>;
  projectId?: Query<string & IsUUID>;
  page?: Query<number & Min<1> & Max<100>>;
  limit?: Query<number & Min<1> & Max<250>>;
  include?: Query<string>;
}

// Response Types
interface EntityResponse {
  id: string;
  type: "item" | "document" | "field" | "execution" | "step";
  title?: string;
  name?: string;
  status?: string;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  relationships?: RelationshipResponse[];
}

interface RelationshipResponse {
  id: string;
  sourceId: string;
  sourceType: string;
  targetId: string;
  targetType: string;
  relationType: string;
  metadata: Record<string, any>;
  createdAt: Date;
  target?: EntityResponse;
  source?: EntityResponse;
}

interface HierarchyNode {
  entity: EntityResponse;
  children?: HierarchyNode[];
  parent?: HierarchyNode;
  level: number;
  path: string[];
}

interface EntityHierarchyResponse {
  rootEntity: EntityResponse;
  hierarchy: HierarchyNode;
  totalNodes: number;
  maxDepth: number;
}

interface SearchResultsResponse {
  items: EntityResponse[];
  documents: EntityResponse[];
  fields: EntityResponse[];
  executions: EntityResponse[];
  steps: EntityResponse[];
  totalResults: number;
  resultCounts: {
    items: number;
    documents: number;
    fields: number;
    executions: number;
    steps: number;
  };
}

// Helper functions
function parseEntityTypes(typesParam?: string): string[] {
  if (!typesParam) return ['item', 'document', 'field', 'execution', 'step'];
  return typesParam.split(',').map(t => t.trim());
}

function parseRelationTypes(relationTypesParam?: string): string[] {
  if (!relationTypesParam) return [];
  return relationTypesParam.split(',').map(r => r.trim());
}

async function getEntityById(type: string, id: string): Promise<EntityResponse | null> {
  switch (type) {
    case 'item':
      const item = await prisma.item.findUnique({ where: { id } });
      return item ? {
        id: item.id,
        type: 'item',
        title: item.type,
        status: item.status,
        metadata: item.metadata,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      } : null;
      
    case 'document':
      const document = await prisma.document.findUnique({ where: { id } });
      return document ? {
        id: document.id,
        type: 'document',
        title: document.type,
        metadata: document.metadata,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      } : null;
      
    case 'field':
      const field = await prisma.field.findUnique({ where: { id } });
      return field ? {
        id: field.id,
        type: 'field',
        name: field.name,
        metadata: field.metadata,
        createdAt: field.createdAt,
        updatedAt: field.updatedAt,
      } : null;
      
    case 'execution':
      const execution = await prisma.flowExecution.findUnique({ where: { id } });
      return execution ? {
        id: execution.id,
        type: 'execution',
        status: execution.status,
        metadata: execution.metadata,
        createdAt: execution.startTime,
        updatedAt: execution.endTime || execution.startTime,
      } : null;
      
    case 'step':
      const step = await prisma.stepExecution.findUnique({ where: { id } });
      return step ? {
        id: step.id,
        type: 'step',
        name: step.stepName,
        status: step.status,
        metadata: step.metadata,
        createdAt: step.startTime,
        updatedAt: step.endTime || step.startTime,
      } : null;
      
    default:
      return null;
  }
}

async function getRelatedEntitiesForItem(itemId: string): Promise<RelationshipResponse[]> {
  const relationships: RelationshipResponse[] = [];
  
  // Get documents related to this item
  const documents = await prisma.document.findMany({
    where: { itemId },
    select: { id: true, type: true, metadata: true, createdAt: true, updatedAt: true },
  });
  
  for (const document of documents) {
    relationships.push({
      id: `item-document-${itemId}-${document.id}`,
      sourceId: itemId,
      sourceType: 'item',
      targetId: document.id,
      targetType: 'document',
      relationType: 'has_document',
      metadata: {},
      createdAt: document.createdAt,
      target: {
        id: document.id,
        type: 'document',
        title: document.type,
        metadata: document.metadata,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      },
    });
  }
  
  // Get fields related to this item
  const fields = await prisma.field.findMany({
    where: { itemId },
    select: { id: true, name: true, type: true, metadata: true, createdAt: true, updatedAt: true },
  });
  
  for (const field of fields) {
    relationships.push({
      id: `item-field-${itemId}-${field.id}`,
      sourceId: itemId,
      sourceType: 'item',
      targetId: field.id,
      targetType: 'field',
      relationType: 'has_field',
      metadata: {},
      createdAt: field.createdAt,
      target: {
        id: field.id,
        type: 'field',
        name: field.name,
        metadata: field.metadata,
        createdAt: field.createdAt,
        updatedAt: field.updatedAt,
      },
    });
  }
  
  // Get execution relationship
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    include: { workflowExecution: true },
  });
  
  if (item?.workflowExecution) {
    relationships.push({
      id: `execution-item-${item.workflowExecution.id}-${itemId}`,
      sourceId: item.workflowExecution.id,
      sourceType: 'execution',
      targetId: itemId,
      targetType: 'item',
      relationType: 'created_item',
      metadata: {},
      createdAt: item.createdAt,
      source: {
        id: item.workflowExecution.id,
        type: 'execution',
        status: item.workflowExecution.status,
        metadata: item.workflowExecution.metadata,
        createdAt: item.workflowExecution.startTime,
        updatedAt: item.workflowExecution.endTime || item.workflowExecution.startTime,
      },
    });
  }
  
  return relationships;
}

async function getRelatedEntitiesForDocument(documentId: string): Promise<RelationshipResponse[]> {
  const relationships: RelationshipResponse[] = [];
  
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: { item: true },
  });
  
  if (document?.item) {
    relationships.push({
      id: `item-document-${document.item.id}-${documentId}`,
      sourceId: document.item.id,
      sourceType: 'item',
      targetId: documentId,
      targetType: 'document',
      relationType: 'has_document',
      metadata: {},
      createdAt: document.createdAt,
      source: {
        id: document.item.id,
        type: 'item',
        title: document.item.type,
        status: document.item.status,
        metadata: document.item.metadata,
        createdAt: document.item.createdAt,
        updatedAt: document.item.updatedAt,
      },
    });
  }
  
  return relationships;
}

async function getRelatedEntitiesForField(fieldId: string): Promise<RelationshipResponse[]> {
  const relationships: RelationshipResponse[] = [];
  
  const field = await prisma.field.findUnique({
    where: { id: fieldId },
    include: { item: true },
  });
  
  if (field?.item) {
    relationships.push({
      id: `item-field-${field.item.id}-${fieldId}`,
      sourceId: field.item.id,
      sourceType: 'item',
      targetId: fieldId,
      targetType: 'field',
      relationType: 'has_field',
      metadata: {},
      createdAt: field.createdAt,
      source: {
        id: field.item.id,
        type: 'item',
        title: field.item.type,
        status: field.item.status,
        metadata: field.item.metadata,
        createdAt: field.item.createdAt,
        updatedAt: field.item.updatedAt,
      },
    });
  }
  
  return relationships;
}

export class RelationshipsController {
  /**
   * Get all related entities for a given entity
   */
  static async getRelatedEntities({
    type,
    id,
    relationTypes,
    include,
    page = 1,
    limit = 50,
  }: GetRelatedEntitiesParams): Promise<PaginatedListResponse<RelationshipResponse>> {
    try {
      // Verify entity exists
      const entity = await getEntityById(entityType, id);
      if (!entity) {
        throw APIError.notFound(`${entityType} with ID ${id} not found`);
      }

      let relationships: RelationshipResponse[] = [];
      
      switch (entityType) {
        case 'item':
          relationships = await getRelatedEntitiesForItem(id);
          break;
        case 'document':
          relationships = await getRelatedEntitiesForDocument(id);
          break;
        case 'field':
          relationships = await getRelatedEntitiesForField(id);
          break;
        default:
          throw APIError.invalidArgument(`Unsupported entity type: ${type}`);
      }

      // Filter by relation types if specified
      const relationTypeFilter = parseRelationTypes(relationTypes);
      if (relationTypeFilter.length > 0) {
        relationships = relationships.filter(rel => 
          relationTypeFilter.includes(rel.relationType)
        );
      }

      // Apply pagination
      const total = relationships.length;
      const skip = (page - 1) * limit;
      const paginatedRelationships = relationships.slice(skip, skip + limit);

      return {
        success: true,
        data: paginatedRelationships,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve related entities: ${error}`);
    }
  }

  /**
   * Get entity hierarchy (parent-child relationships)
   */
  static async getEntityHierarchy({
    entityType,
    id,
    depth = 3,
    direction = 'both',
  }: GetEntityHierarchyParams): Promise<SingleResponse<EntityHierarchyResponse>> {
    try {
      const entity = await getEntityById(entityType, id);
      if (!entity) {
        throw APIError.notFound(`${entityType} with ID ${id} not found`);
      }

      // Build hierarchy node
      const buildHierarchyNode = async (
        currentEntity: EntityResponse,
        currentLevel: number,
        maxDepth: number,
        path: string[]
      ): Promise<HierarchyNode> => {
        const node: HierarchyNode = {
          entity: currentEntity,
          level: currentLevel,
          path: [...path, currentEntity.id],
        };

        if (currentLevel < maxDepth) {
          // Get related entities (children)
          const relationships = await getRelatedEntitiesForItem(currentEntity.id);
          const children: HierarchyNode[] = [];

          for (const rel of relationships) {
            if (rel.target && !path.includes(rel.target.id)) {
              const childNode = await buildHierarchyNode(
                rel.target,
                currentLevel + 1,
                maxDepth,
                node.path
              );
              childNode.parent = node;
              children.push(childNode);
            }
          }

          if (children.length > 0) {
            node.children = children;
          }
        }

        return node;
      };

      const hierarchy = await buildHierarchyNode(entity, 0, depth, []);

      // Calculate total nodes and max depth
      const calculateStats = (node: HierarchyNode): { totalNodes: number; maxDepth: number } => {
        let totalNodes = 1;
        let maxDepth = node.level;

        if (node.children) {
          for (const child of node.children) {
            const childStats = calculateStats(child);
            totalNodes += childStats.totalNodes;
            maxDepth = Math.max(maxDepth, childStats.maxDepth);
          }
        }

        return { totalNodes, maxDepth };
      };

      const stats = calculateStats(hierarchy);

      const response: EntityHierarchyResponse = {
        rootEntity: entity,
        hierarchy,
        totalNodes: stats.totalNodes,
        maxDepth: stats.maxDepth,
      };

      return {
        success: true,
        data: response,
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve entity hierarchy: ${error}`);
    }
  }

  /**
   * Search across all entity types
   */
  static async searchEntities({
    query,
    types,
    projectId,
    page = 1,
    limit = 50,
    include,
  }: SearchEntitiesParams): Promise<SingleResponse<SearchResultsResponse>> {
    try {
      const entityTypes = parseEntityTypes(types);
      const searchResults: SearchResultsResponse = {
        items: [],
        documents: [],
        fields: [],
        executions: [],
        steps: [],
        totalResults: 0,
        resultCounts: {
          items: 0,
          documents: 0,
          fields: 0,
          executions: 0,
          steps: 0,
        },
      };

      // Search items
      if (entityTypes.includes('item')) {
        const where: any = {
          OR: [
            { type: { contains: query, mode: 'insensitive' } },
            { status: { contains: query, mode: 'insensitive' } },
          ],
        };

        if (projectId) {
          where.workflowExecution = { projectId };
        }

        const items = await prisma.item.findMany({
          where,
          take: limit,
          orderBy: { createdAt: 'desc' },
        });

        searchResults.items = items.map(item => ({
          id: item.id,
          type: 'item',
          title: item.type,
          status: item.status,
          metadata: item.metadata,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        }));

        searchResults.resultCounts.items = items.length;
      }

      // Search documents
      if (entityTypes.includes('document')) {
        const where: any = {
          OR: [
            { type: { contains: query, mode: 'insensitive' } },
            { content: { contains: query, mode: 'insensitive' } },
          ],
        };

        if (projectId) {
          where.item = {
            workflowExecution: { projectId },
          };
        }

        const documents = await prisma.document.findMany({
          where,
          take: limit,
          orderBy: { createdAt: 'desc' },
        });

        searchResults.documents = documents.map(document => ({
          id: document.id,
          type: 'document',
          title: document.type,
          metadata: document.metadata,
          createdAt: document.createdAt,
          updatedAt: document.updatedAt,
        }));

        searchResults.resultCounts.documents = documents.length;
      }

      // Search fields
      if (entityTypes.includes('field')) {
        const where: any = {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { type: { contains: query, mode: 'insensitive' } },
          ],
        };

        if (projectId) {
          where.item = {
            workflowExecution: { projectId },
          };
        }

        const fields = await prisma.field.findMany({
          where,
          take: limit,
          orderBy: { createdAt: 'desc' },
        });

        searchResults.fields = fields.map(field => ({
          id: field.id,
          type: 'field',
          name: field.name,
          metadata: field.metadata,
          createdAt: field.createdAt,
          updatedAt: field.updatedAt,
        }));

        searchResults.resultCounts.fields = fields.length;
      }

      // Search executions
      if (entityTypes.includes('execution')) {
        const where: any = {
          OR: [
            { status: { contains: query, mode: 'insensitive' } },
            { workflowId: { contains: query, mode: 'insensitive' } },
          ],
        };

        if (projectId) {
          where.projectId = projectId;
        }

        const executions = await prisma.flowExecution.findMany({
          where,
          take: limit,
          orderBy: { startTime: 'desc' },
        });

        searchResults.executions = executions.map(execution => ({
          id: execution.id,
          type: 'execution',
          status: execution.status,
          metadata: execution.metadata,
          createdAt: execution.startTime,
          updatedAt: execution.endTime || execution.startTime,
        }));

        searchResults.resultCounts.executions = executions.length;
      }

      // Search step executions
      if (entityTypes.includes('step')) {
        const where: any = {
          OR: [
            { stepName: { contains: query, mode: 'insensitive' } },
            { status: { contains: query, mode: 'insensitive' } },
          ],
        };

        if (projectId) {
          where.flowExecution = { projectId };
        }

        const steps = await prisma.stepExecution.findMany({
          where,
          take: limit,
          orderBy: { startTime: 'desc' },
        });

        searchResults.steps = steps.map(step => ({
          id: step.id,
          type: 'step',
          name: step.stepName,
          status: step.status,
          metadata: step.metadata,
          createdAt: step.startTime,
          updatedAt: step.endTime || step.startTime,
        }));

        searchResults.resultCounts.steps = steps.length;
      }

      searchResults.totalResults = Object.values(searchResults.resultCounts).reduce((sum, count) => sum + count, 0);

      return {
        success: true,
        data: searchResults,
      };
    } catch (error) {
      throw APIError.internal(`Failed to search entities: ${error}`);
    }
  }
}

// API Routes
export const getRelatedEntities = api<
  GetRelatedEntitiesParams,
  PaginatedListResponse<RelationshipResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/entities/:entityType/:id/related",
    tags: ["Relationships"],
  },
  RelationshipsController.getRelatedEntities
);

export const getEntityHierarchy = api<
  GetEntityHierarchyParams,
  SingleResponse<EntityHierarchyResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/entities/:entityType/:id/hierarchy",
    tags: ["Relationships"],
  },
  RelationshipsController.getEntityHierarchy
);

export const searchEntities = api<
  SearchEntitiesParams,
  SingleResponse<SearchResultsResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/entities/search",
    tags: ["Relationships"],
  },
  RelationshipsController.searchEntities
);