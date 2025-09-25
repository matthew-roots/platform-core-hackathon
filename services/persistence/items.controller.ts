import { api } from "encore.dev/api";
import { APIError } from "encore.dev/api";
import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { prisma } from "@/db/connection";
import { IsUUID } from "../types/validations";
import type { SingleResponse, PaginatedListResponse } from "../../types/responses";

// Request/Response Interfaces
interface GetItemParams {
  id: string & IsUUID;
  include?: Query<string>;
}

interface ListItemsParams {
  page?: Query<number & Min<1> & Max<100>>;
  limit?: Query<number & Min<1> & Max<250>>;
  status?: Query<string>;
  projectId?: Query<string & IsUUID>;
  type?: Query<string>;
  search?: Query<string>;
  sortBy?: Query<string>;
  sortOrder?: Query<"asc" | "desc">;
  include?: Query<string>;
}

interface UpdateItemParams {
  id: string & IsUUID;
}

interface UpdateItemBody {
  status?: string;
  metadata?: Record<string, any>;
  priority?: number;
  assignedTo?: string;
}

interface GetItemFieldsParams {
  id: string & IsUUID;
  include?: Query<string>;
}

interface GetItemDocumentsParams {
  id: string & IsUUID;
  page?: Query<number & Min<1> & Max<100>>;
  limit?: Query<number & Min<1> & Max<250>>;
  type?: Query<string>;
}

// Item Response Types
interface ItemResponse {
  id: string;
  workflowExecutionId: string;
  status: string;
  type: string;
  priority: number;
  metadata: Record<string, any>;
  assignedTo?: string;
  createdAt: Date;
  updatedAt: Date;
  documents?: DocumentResponse[];
  fields?: FieldResponse[];
}

interface DocumentResponse {
  id: string;
  itemId: string;
  type: string;
  url?: string;
  content?: string;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

interface FieldResponse {
  id: string;
  itemId: string;
  name: string;
  value: any;
  type: string;
  isRequired: boolean;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// Helper function to parse include parameter
function parseIncludes(includeParam?: string): Record<string, boolean | object> {
  if (!includeParam) return {};
  
  const includes: Record<string, boolean | object> = {};
  const parts = includeParam.split(',');
  
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed === 'documents') {
      includes.documents = true;
    } else if (trimmed === 'fields') {
      includes.fields = true;
    } else if (trimmed === 'all') {
      includes.documents = true;
      includes.fields = true;
    }
  }
  
  return includes;
}

export class ItemsController {
  /**
   * Get single item with optional relations
   */
  static async getItem({ id, include }: GetItemParams): Promise<SingleResponse<ItemResponse>> {
    try {
      const includes = parseIncludes(include);
      
      const item = await prisma.item.findUnique({
        where: { id },
        include: includes,
      });

      if (!item) {
        throw APIError.notFound(`Item with ID ${id} not found`);
      }

      return {
        success: true,
        data: item as ItemResponse,
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve item: ${error}`);
    }
  }

  /**
   * List items with filtering, pagination, and sorting
   */
  static async listItems({
    page = 1,
    limit = 50,
    status,
    projectId,
    type,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    include,
  }: ListItemsParams): Promise<ListResponse<ItemResponse>> {
    try {
      const skip = (page - 1) * limit;
      const includes = parseIncludes(include);

      // Build where clause
      const where: any = {};
      
      if (status) where.status = status;
      if (type) where.type = type;
      if (search) {
        where.OR = [
          { type: { contains: search, mode: 'insensitive' } },
          { status: { contains: search, mode: 'insensitive' } },
        ];
      }

      // Add project filter through workflow execution
      if (projectId) {
        where.workflowExecution = {
          projectId,
        };
      }

      // Build orderBy clause
      const orderBy: any = {};
      orderBy[sortBy] = sortOrder;

      const [items, total] = await Promise.all([
        prisma.item.findMany({
          where,
          include: includes,
          skip,
          take: limit,
          orderBy,
        }),
        prisma.item.count({ where }),
      ]);

      return {
        success: true,
        data: items as ItemResponse[],
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw APIError.internal(`Failed to list items: ${error}`);
    }
  }

  /**
   * Update item data
   */
  static async updateItem(
    { id }: UpdateItemParams,
    body: UpdateItemBody
  ): Promise<SingleResponse<ItemResponse>> {
    try {
      const existingItem = await prisma.item.findUnique({
        where: { id },
      });

      if (!existingItem) {
        throw APIError.notFound(`Item with ID ${id} not found`);
      }

      const updatedItem = await prisma.item.update({
        where: { id },
        data: {
          ...body,
          updatedAt: new Date(),
        },
        include: {
          documents: true,
          fields: true,
        },
      });

      return {
        success: true,
        data: updatedItem as ItemResponse,
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to update item: ${error}`);
    }
  }

  /**
   * Get item fields
   */
  static async getItemFields({
    id,
    include,
  }: GetItemFieldsParams): Promise<ListResponse<FieldResponse>> {
    try {
      const item = await prisma.item.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!item) {
        throw APIError.notFound(`Item with ID ${id} not found`);
      }

      const fields = await prisma.field.findMany({
        where: { itemId: id },
        orderBy: { createdAt: 'asc' },
      });

      return {
        success: true,
        data: fields as FieldResponse[],
        pagination: {
          page: 1,
          limit: fields.length,
          total: fields.length,
          pages: 1,
        },
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve item fields: ${error}`);
    }
  }

  /**
   * Get item documents
   */
  static async getItemDocuments({
    id,
    page = 1,
    limit = 50,
    type,
  }: GetItemDocumentsParams): Promise<ListResponse<DocumentResponse>> {
    try {
      const item = await prisma.item.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!item) {
        throw APIError.notFound(`Item with ID ${id} not found`);
      }

      const skip = (page - 1) * limit;
      const where: any = { itemId: id };
      
      if (type) where.type = type;

      const [documents, total] = await Promise.all([
        prisma.document.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.document.count({ where }),
      ]);

      return {
        success: true,
        data: documents as DocumentResponse[],
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve item documents: ${error}`);
    }
  }
}

// API Routes

// Test endpoint without auth
export const testPersistence = api<{}, { status: string }>(
  {
    auth: false,
    expose: true,
    method: "GET",
    path: "/api/persistence/test",
  },
  async (): Promise<{ status: string }> => {
    try {
      // Test with user table which should exist
      const userCount = await prisma.user.count();
      
      // Test persistence tables
      let persistenceInfo = "";
      try {
        const itemCount = await prisma.item.count();
        const documentCount = await prisma.document.count();
        const fieldCount = await prisma.field.count();
        persistenceInfo = `Items: ${itemCount}, Documents: ${documentCount}, Fields: ${fieldCount}`;
      } catch (e) {
        persistenceInfo = `Persistence tables not available: ${e.message}`;
      }
      
      return { 
        status: `Persistence service is working! Users: ${userCount}, ${persistenceInfo}` 
      };
    } catch (error) {
      return { status: `Persistence service error: ${error}` };
    }
  }
);

export const getItem = api<GetItemParams, SingleResponse<ItemResponse>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/items/:id",
    tags: ["Items"],
  },
  ItemsController.getItem
);

export const listItems = api<ListItemsParams, PaginatedListResponse<ItemResponse>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/items",
    tags: ["Items"],
  },
  ItemsController.listItems
);

export const updateItem = api<UpdateItemParams & UpdateItemBody, SingleResponse<ItemResponse>>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/api/items/:id",
    tags: ["Items"],
  },
  async (params) => {
    const { id, ...body } = params;
    return ItemsController.updateItem({ id }, body);
  }
);

export const getItemFields = api<GetItemFieldsParams, PaginatedListResponse<FieldResponse>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/items/:id/fields",
    tags: ["Items"],
  },
  ItemsController.getItemFields
);

export const getItemDocuments = api<GetItemDocumentsParams, PaginatedListResponse<DocumentResponse>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/items/:id/documents",
    tags: ["Items"],
  },
  ItemsController.getItemDocuments
);