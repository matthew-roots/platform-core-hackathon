import log from "encore.dev/log";
import { v7 as uuidv7 } from "uuid";
import { prisma, Prisma } from "@/db/connection";
import {
  Item,
  CreateItemInput,
  UpdateItemInput,
  EmbeddedTag,
  ItemFile,
} from "@/work-item/domain/entities/item.entity";
import {
  ItemRepository,
  ItemFilters,
  ItemPaginated,
  NextItemFilters,
} from "@/work-item/domain/ports/repositories/item.repository";
import {
  GridSearchFilters,
  GridSearchPaginated,
  ItemGridRowDto,
} from "@/work-item/application/dtos/grid-search.dto";
import { IsUUID } from "@roots-ai/platform-types/validations";
import { PostgresCounterService } from "@/work-item/infrastructure/adapters/services/postgres-counter.service";

// System user UUID for operations not performed by a specific user
const SYSTEM_USER_ID = "00000000-0000-7000-8000-000000000000";

/**
 * Postgres implementation of ItemRepository
 */
export class PostgresItemRepository implements ItemRepository {
  private counterService: PostgresCounterService;

  constructor() {
    this.counterService = new PostgresCounterService();
  }

  /**
   * Create a new work item
   */
  async create(data: CreateItemInput): Promise<Item> {
    try {
      const id = uuidv7() as string & IsUUID;
      const organizationId = data.organizationId;

      // Get next display ID for the project
      const displayId = await this.counterService.allocateDisplayId(
        data.projectId,
        organizationId,
      );

      const workItem = await prisma.item.create({
        data: {
          id,
          organizationId,
          displayId,
          projectId: data.projectId,
          assignedTo: data.assignedTo || (SYSTEM_USER_ID as string & IsUUID),
          assignedBy: data.assignedBy || (SYSTEM_USER_ID as string & IsUUID),
          lastUpdatedBy: data.assignedBy || (SYSTEM_USER_ID as string & IsUUID),
          status: data.status,
          deletedAt: data.deletedAt,
        },
        include: {
          tags: true,
          files: true,
        },
      });

      return this.mapToItem(workItem);
    } catch (error) {
      log.error("Failed to create work item", { error, data });
      throw new Error(`Failed to create work item: ${error}`);
    }
  }

  /**
   * Find work item by ID
   */
  async findById(id: string, organizationId: string): Promise<Item | null> {
    try {
      const item = await prisma.item.findUnique({
        where: {
          itemId: {
            organizationId: organizationId as string & IsUUID,
            id: id as string & IsUUID,
          },
        },
        include: {
          tags: true,
          files: true,
        },
      });
      return item ? this.mapToItem(item) : null;
    } catch (error) {
      log.error("Failed to find work item by ID", {
        error,
        id,
        organizationId,
      });
      throw new Error(`Failed to find work item: ${error}`);
    }
  }

  /**
   * Find work item by display ID within a project
   */
  async findByDisplayId(
    projectId: string,
    displayId: number,
    organizationId: string,
  ): Promise<Item | null> {
    try {
      const item = await prisma.item.findFirst({
        where: {
          organizationId: organizationId as string & IsUUID,
          projectId: projectId as string & IsUUID,
          displayId,
        },
        include: {
          tags: true,
          files: true,
        },
      });

      return item ? this.mapToItem(item) : null;
    } catch (error) {
      log.error("Failed to find work item by display ID", {
        error,
        projectId,
        displayId,
        organizationId,
      });
      throw new Error(`Failed to find work item: ${error}`);
    }
  }

  /**
   * Find all work items with optional filtering and pagination
   */
  async findAll(filters?: ItemFilters): Promise<ItemPaginated> {
    try {
      const page = filters?.page || 1;
      const limit = filters?.limit || 50;
      const offset = (page - 1) * limit;

      const where: Prisma.ItemWhereInput = {
        deletedAt: null,
      };

      if (filters?.organizationId) {
        where.organizationId = filters.organizationId as string & IsUUID;
      }
      if (filters?.projectId) {
        where.projectId = filters.projectId as string & IsUUID;
      }
      if (filters?.status) {
        where.status = filters.status;
      }
      if (filters?.assignedTo) {
        where.assignedTo = filters.assignedTo as string & IsUUID;
      }

      const [workItems, total] = await Promise.all([
        prisma.item.findMany({
          where,
          include: {
            tags: true,
            files: true,
          },
          orderBy: {
            createdAt: "desc",
          },
          skip: offset,
          take: limit,
        }),
        prisma.item.count({ where }),
      ]);

      const items = workItems.map((item) => this.mapToItem(item));

      return {
        items,
        total,
        page,
        limit,
        hasMore: total > page * limit,
      };
    } catch (error) {
      log.error("Failed to find work items", { error, filters });
      throw new Error(`Failed to find work items: ${error}`);
    }
  }

  /**
   * Update a work item
   */
  async update(
    id: string,
    data: UpdateItemInput,
    organizationId: string,
  ): Promise<Item> {
    try {
      const updateData: Prisma.ItemUpdateInput = {};

      if (data.assignedTo) {
        updateData.assignedToUser = {
          connect: { id: data.assignedTo },
        };
      }
      if (data.assignedBy) {
        updateData.assignedByUser = {
          connect: { id: data.assignedBy },
        };
      }
      if (data.lastUpdatedBy) {
        updateData.lastUpdatedByUser = {
          connect: { id: data.lastUpdatedBy },
        };
      }
      if (data.status !== undefined) {
        updateData.status = data.status;
      }
      if (data.deletedAt !== undefined) updateData.deletedAt = data.deletedAt;

      const item = await prisma.item.update({
        where: {
          itemId: {
            organizationId: organizationId as string & IsUUID,
            id: id as string & IsUUID,
          },
        },
        data: updateData,
        include: {
          tags: true,
          files: true,
        },
      });

      return this.mapToItem(item);
    } catch (error) {
      log.error("Failed to update work item", {
        error,
        id,
        data,
        organizationId,
      });
      throw new Error(`Failed to update work item: ${error}`);
    }
  }

  /**
   * Soft delete a work item
   */
  async delete(id: string, organizationId: string): Promise<void> {
    try {
      await prisma.item.update({
        where: {
          itemId: {
            organizationId: organizationId as string & IsUUID,
            id: id as string & IsUUID,
          },
        },
        data: {
          deletedAt: new Date(),
        },
      });
    } catch (error) {
      log.error("Failed to delete work item", { error, id, organizationId });
      throw new Error(`Failed to delete work item: ${error}`);
    }
  }

  /**
   * Find work items by project ID
   */
  async findByProjectId(
    projectId: string,
    filters?: ItemFilters,
  ): Promise<ItemPaginated> {
    return this.findAll({
      ...filters,
      projectId,
    });
  }

  /**
   * Assign work item to a user
   */
  async assignItem(
    id: string,
    assignedTo: string,
    assignedBy: string,
    organizationId?: string,
  ): Promise<Item> {
    if (!organizationId) {
      throw new Error("organizationId is required for assignment");
    }

    return this.update(
      id,
      {
        assignedTo: assignedTo as string & IsUUID,
        assignedBy: assignedBy as string & IsUUID,
        lastUpdatedBy: assignedBy as string & IsUUID,
      },
      organizationId,
    );
  }

  /**
   * Find candidate items for processing (fallback when advanced filtering isn't supported)
   */
  async findCandidateItems(
    filters: Omit<NextItemFilters, "tagsInclude" | "tagsExclude">,
  ): Promise<Item[]> {
    try {
      const where: Prisma.ItemWhereInput = {
        organizationId: filters.organizationId as string & IsUUID,
        projectId: filters.projectId as string & IsUUID,
        status: { in: filters.statuses },
        deletedAt: null,
      };

      if (filters.itemId) {
        where.id = filters.itemId as string & IsUUID;
      }
      // Note: clientId field doesn't exist in new Item model, so removing this filter

      const items = await prisma.item.findMany({
        where,
        include: {
          tags: true,
          files: true,
        },
        orderBy: [{ createdAt: "asc" }], // Remove priority ordering since priority field doesn't exist
        take: 100, // Reasonable limit for candidate selection
      });

      return items.map((item) => this.mapToItem(item));
    } catch (error) {
      log.error("Failed to find candidate items", { error, filters });
      throw new Error(`Failed to find candidate items: ${error}`);
    }
  }

  /**
   * Map Prisma Item to domain Item entity
   */
  private mapToItem(
    item: Prisma.ItemGetPayload<{
      include: { tags: true; files: true };
    }>,
  ): Item {
    const tags: EmbeddedTag[] = item.tags.map((tag) => ({
      id: tag.id,
      value: tag.value,
      createdAt: tag.createdAt,
      updatedAt: tag.updatedAt,
    }));

    const files: ItemFile[] | undefined = item.files?.map((file) => ({
      id: file.id,
      workspaceId: file.workspaceId,
      filename: file.filename,
      originalFilename: file.filename,
      mimeType: file.mimeType,
      fileSize: file.fileSize,
    }));

    return {
      id: item.id,
      organizationId: item.organizationId,
      displayId: item.displayId,
      projectId: item.projectId,
      assignedTo: item.assignedTo,
      assignedBy: item.assignedBy,
      lastUpdatedBy: item.lastUpdatedBy,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      deletedAt: item.deletedAt,
      tags,
      files,
    };
  }

  /**
   * Search items for AG Grid with advanced filtering, sorting, and pagination
   */
  async searchItemsForGrid(filters: GridSearchFilters): Promise<GridSearchPaginated> {
    try {
      const { startRow, endRow, sortField, sortDirection, ...searchFilters } = filters;
      const limit = endRow - startRow;

      // Build base where clause
      const where: Prisma.ItemWhereInput = {
        organizationId: searchFilters.organizationId as string & IsUUID,
        projectId: searchFilters.projectId as string & IsUUID,
        deletedAt: null,
      };

      // Apply status filters
      if (searchFilters.status) {
        if (Array.isArray(searchFilters.status)) {
          where.status = { in: searchFilters.status };
        } else {
          where.status = searchFilters.status;
        }
      }

      // Apply user filters
      if (searchFilters.assignedTo) {
        if (Array.isArray(searchFilters.assignedTo)) {
          where.assignedTo = { in: searchFilters.assignedTo as (string & IsUUID)[] };
        } else {
          where.assignedTo = searchFilters.assignedTo as string & IsUUID;
        }
      }

      if (searchFilters.assignedBy) {
        if (Array.isArray(searchFilters.assignedBy)) {
          where.assignedBy = { in: searchFilters.assignedBy as (string & IsUUID)[] };
        } else {
          where.assignedBy = searchFilters.assignedBy as string & IsUUID;
        }
      }

      if (searchFilters.lastUpdatedBy) {
        if (Array.isArray(searchFilters.lastUpdatedBy)) {
          where.lastUpdatedBy = { in: searchFilters.lastUpdatedBy as (string & IsUUID)[] };
        } else {
          where.lastUpdatedBy = searchFilters.lastUpdatedBy as string & IsUUID;
        }
      }

      // Apply date filters
      if (searchFilters.createdAtFrom || searchFilters.createdAtTo) {
        where.createdAt = {};
        if (searchFilters.createdAtFrom) {
          where.createdAt.gte = searchFilters.createdAtFrom;
        }
        if (searchFilters.createdAtTo) {
          where.createdAt.lte = searchFilters.createdAtTo;
        }
      }

      if (searchFilters.updatedAtFrom || searchFilters.updatedAtTo) {
        where.updatedAt = {};
        if (searchFilters.updatedAtFrom) {
          where.updatedAt.gte = searchFilters.updatedAtFrom;
        }
        if (searchFilters.updatedAtTo) {
          where.updatedAt.lte = searchFilters.updatedAtTo;
        }
      }

      // Apply display ID range filters
      if (searchFilters.displayIdFrom || searchFilters.displayIdTo) {
        where.displayId = {};
        if (searchFilters.displayIdFrom) {
          where.displayId.gte = searchFilters.displayIdFrom;
        }
        if (searchFilters.displayIdTo) {
          where.displayId.lte = searchFilters.displayIdTo;
        }
      }

      // Apply global text search (searches across multiple fields)
      if (searchFilters.searchText || searchFilters.globalFilter) {
        const searchTerm = searchFilters.searchText || searchFilters.globalFilter;
        // Note: This is a simplified text search. In production, you might want to use
        // PostgreSQL full-text search or a dedicated search engine like Elasticsearch
        where.OR = [
          { displayId: isNaN(Number(searchTerm)) ? undefined : Number(searchTerm) },
          // Add more searchable fields as needed
        ].filter(Boolean);
      }

      // Build order by clause
      const orderBy: Prisma.ItemOrderByWithRelationInput[] = [];
      if (sortField && sortDirection) {
        const direction = sortDirection === 'desc' ? 'desc' : 'asc';

        switch (sortField) {
          case 'displayId':
            orderBy.push({ displayId: direction });
            break;
          case 'status':
            orderBy.push({ status: direction });
            break;
          case 'assignedTo':
            orderBy.push({ assignedTo: direction });
            break;
          case 'assignedBy':
            orderBy.push({ assignedBy: direction });
            break;
          case 'lastUpdatedBy':
            orderBy.push({ lastUpdatedBy: direction });
            break;
          case 'createdAt':
            orderBy.push({ createdAt: direction });
            break;
          case 'updatedAt':
            orderBy.push({ updatedAt: direction });
            break;
          default:
            orderBy.push({ createdAt: 'desc' });
        }
      } else {
        orderBy.push({ createdAt: 'desc' });
      }

      // Execute queries
      const [items, totalRows] = await Promise.all([
        prisma.item.findMany({
          where,
          include: {
            tags: true,
            itemReviews: true,
            files: true,
            assignedToUser: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            assignedByUser: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            lastUpdatedByUser: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            DocumentVersion: {
              select: {
                id: true,
                versionNumber: true,
                document: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
            FieldVersion: {
              select: {
                id: true,
                status: true,
                fieldExtraction: {
                  select: {
                    id: true,
                    status: true,
                  },
                },
              },
            },
          },
          orderBy,
          skip: startRow,
          take: limit,
        }),
        prisma.item.count({ where }),
      ]);

      // Map to grid row DTOs with resolved entity relationships
      const gridRows: ItemGridRowDto[] = items.map((item) => {
        // Helper function to format user display name
        const formatUserName = (user: { firstName: string | null; lastName: string | null; email: string } | null): string => {
          if (!user) return '';
          const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
          return fullName || user.email;
        };

        // Format item review information
        const reviewSummary = item.itemReviews?.map((review) => ({
          id: review.id,
          status: review.status,
          createdAt: review.createdAt
        })) || [];

        // Format document information - DocumentVersion is an array
        const documentSummary = Array.isArray(item.DocumentVersion)
          ? item.DocumentVersion.map((docVersion) => ({
              id: docVersion.id,
              versionNumber: docVersion.versionNumber,
              documentName: docVersion.document?.name || 'Unknown Document'
            }))
          : [];

        // Format field extraction information - FieldVersion is an array
        const fieldExtractionSummary = Array.isArray(item.FieldVersion)
          ? item.FieldVersion.map((fieldVersion) => ({
              id: fieldVersion.id,
              status: fieldVersion.status,
              extractionStatus: fieldVersion.fieldExtraction?.status
            }))
          : [];

        return {
          id: item.id,
          organizationId: item.organizationId,
          displayId: item.displayId,
          projectId: item.projectId,
          assignedTo: item.assignedTo,
          assignedBy: item.assignedBy,
          lastUpdatedBy: item.lastUpdatedBy,
          status: item.status,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          deletedAt: item.deletedAt,

          // Computed fields with resolved entities
          statusDisplay: this.getStatusDisplay(item.status),
          reviewCount: item.itemReviews?.length || 0,
          documentCount: Array.isArray(item.DocumentVersion) ? item.DocumentVersion.length : 0,
          tagCount: item.tags?.length || 0,

          // Resolved user names
          assignedToName: formatUserName(item.assignedToUser),
          assignedByName: formatUserName(item.assignedByUser),
          lastUpdatedByName: formatUserName(item.lastUpdatedByUser),

          // Resolved entity data
          itemReviews: reviewSummary,
          documents: documentSummary,
          fieldExtractions: fieldExtractionSummary,
        };
      });

      const hasMore = totalRows > endRow;

      return {
        items: gridRows,
        totalRows,
        hasMore,
        startRow,
        endRow,
      };
    } catch (error) {
      log.error("Failed to search items for grid", { error, filters });
      throw new Error(`Failed to search items for grid: ${error}`);
    }
  }

  /**
   * Helper method to get display-friendly status text
   */
  private getStatusDisplay(status: string): string {
    switch (status) {
      case 'QUEUED':
        return 'Queued';
      case 'IN_PROGRESS':
        return 'In Progress';
      case 'COMPLETE':
        return 'Complete';
      case 'DEFERRED':
        return 'Deferred';
      case 'REVIEW':
        return 'Under Review';
      case 'CLOSED':
        return 'Closed';
      case 'FAILED':
        return 'Failed';
      default:
        return status;
    }
  }
}
