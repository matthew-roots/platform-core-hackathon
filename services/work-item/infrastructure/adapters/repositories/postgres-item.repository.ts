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
}
