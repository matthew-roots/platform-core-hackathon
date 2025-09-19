import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { ListItemsUseCase } from "./list-items.usecase";
import { ItemService } from "@/work-item/domain/services/item.service";
import { createTestItemCollection } from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

describe("ListItemsUseCase", () => {
  let useCase: ListItemsUseCase;
  let mockItemService: ItemService;

  beforeEach(() => {
    mockItemService = {
      listItems: vi.fn(),
      listItemsByProject: vi.fn(),
    } as unknown as ItemService;

    useCase = new ListItemsUseCase(mockItemService);
  });

  describe("execute", () => {
    it("should list all items without filters", async () => {
      const items = createTestItemCollection();
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute();

      expect(mockItemService.listItems).toHaveBeenCalledWith(undefined);
      expect(result).toEqual(paginatedResult);
      expect(result.items).toHaveLength(5);
    });

    it("should list items with organization filter", async () => {
      const items = createTestItemCollection();
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
      };
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(
        result.items.every(
          (item) => item.organizationId === TEST_UUIDS.ORGANIZATION_1,
        ),
      ).toBe(true);
    });

    it("should list items with project filter", async () => {
      const items = createTestItemCollection();
      const filters = {
        projectId: TEST_UUIDS.PROJECT_1,
      };
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(
        result.items.every((item) => item.projectId === TEST_UUIDS.PROJECT_1),
      ).toBe(true);
    });

    it("should list items with status filter", async () => {
      const items = createTestItemCollection().filter(
        (item) => item.statusId === 1,
      );
      const filters = {
        statusId: 1,
      };
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(result.items.every((item) => item.statusId === 1)).toBe(true);
    });

    it("should list items with assignment filter", async () => {
      const items = createTestItemCollection();
      const filters = {
        assignedTo: TEST_UUIDS.USER_1,
      };
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(result).toEqual(paginatedResult);
    });

    it("should list items with lock status filter", async () => {
      const lockedItems = createTestItemCollection().filter(
        (item) => item.locked,
      );
      const filters = {
        locked: true,
      };
      const paginatedResult = {
        items: lockedItems,
        total: lockedItems.length,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(result.items.every((item) => item.locked === true)).toBe(true);
    });

    it("should list items with pagination", async () => {
      const items = createTestItemCollection().slice(0, 2); // First page
      const filters = {
        page: 1,
        limit: 2,
      };
      const paginatedResult = {
        items,
        total: 5, // Total items available
        hasMore: true, // More items available
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(5);
      expect(result.hasMore).toBe(true);
    });

    it("should handle empty result set", async () => {
      const filters = {
        statusId: 999, // Non-existent status
      };
      const paginatedResult = {
        items: [],
        total: 0,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
      expect(result.hasMore).toBe(false);
    });

    it("should handle service errors", async () => {
      const error = new Error("Database connection failed");

      (mockItemService.listItems as Mock).mockRejectedValue(error);

      await expect(useCase.execute()).rejects.toThrow(
        "Database connection failed",
      );
    });

    it("should combine multiple filters", async () => {
      const items = createTestItemCollection().slice(0, 1);
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: 1,
        locked: false,
        page: 1,
        limit: 10,
      };
      const paginatedResult = {
        items,
        total: 1,
        hasMore: false,
      };

      (mockItemService.listItems as Mock).mockResolvedValue(paginatedResult);

      const result = await useCase.execute(filters);

      expect(mockItemService.listItems).toHaveBeenCalledWith(filters);
      expect(result).toEqual(paginatedResult);
    });
  });

  describe("executeByProject", () => {
    it("should list items for a specific project", async () => {
      const projectId = TEST_UUIDS.PROJECT_1;
      const items = createTestItemCollection();
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItemsByProject as Mock).mockResolvedValue(
        paginatedResult,
      );

      const result = await useCase.executeByProject(projectId);

      expect(mockItemService.listItemsByProject).toHaveBeenCalledWith(
        projectId,
        undefined,
      );
      expect(result).toEqual(paginatedResult);
    });

    it("should list items for a project with additional filters", async () => {
      const projectId = TEST_UUIDS.PROJECT_2;
      const filters = {
        statusId: 2,
        locked: false,
      };
      const items = createTestItemCollection().slice(0, 2);
      const paginatedResult = {
        items,
        total: items.length,
        hasMore: false,
      };

      (mockItemService.listItemsByProject as Mock).mockResolvedValue(
        paginatedResult,
      );

      const result = await useCase.executeByProject(projectId, filters);

      expect(mockItemService.listItemsByProject).toHaveBeenCalledWith(
        projectId,
        filters,
      );
      expect(result).toEqual(paginatedResult);
    });

    it("should handle project with no items", async () => {
      const projectId = TEST_UUIDS.generateTestId("project", 99);
      const paginatedResult = {
        items: [],
        total: 0,
        hasMore: false,
      };

      (mockItemService.listItemsByProject as Mock).mockResolvedValue(
        paginatedResult,
      );

      const result = await useCase.executeByProject(projectId);

      expect(mockItemService.listItemsByProject).toHaveBeenCalledWith(
        projectId,
        undefined,
      );
      expect(result.items).toHaveLength(0);
    });

    it("should handle project-specific pagination", async () => {
      const projectId = TEST_UUIDS.PROJECT_1;
      const filters = {
        page: 2,
        limit: 3,
      };
      const items = createTestItemCollection().slice(3, 5); // Second page
      const paginatedResult = {
        items,
        total: 5,
        hasMore: false,
      };

      (mockItemService.listItemsByProject as Mock).mockResolvedValue(
        paginatedResult,
      );

      const result = await useCase.executeByProject(projectId, filters);

      expect(mockItemService.listItemsByProject).toHaveBeenCalledWith(
        projectId,
        filters,
      );
      expect(result.items).toHaveLength(2);
      expect(result.hasMore).toBe(false);
    });

    it("should handle service errors for project listing", async () => {
      const projectId = TEST_UUIDS.PROJECT_1;
      const error = new Error("Project not found");

      (mockItemService.listItemsByProject as Mock).mockRejectedValue(error);

      await expect(useCase.executeByProject(projectId)).rejects.toThrow(
        "Project not found",
      );
    });

    it("should handle invalid project ID", async () => {
      const invalidProjectId = "invalid-project";
      const error = new Error("Invalid project ID format");

      (mockItemService.listItemsByProject as Mock).mockRejectedValue(error);

      await expect(useCase.executeByProject(invalidProjectId)).rejects.toThrow(
        "Invalid project ID format",
      );
    });
  });
});
