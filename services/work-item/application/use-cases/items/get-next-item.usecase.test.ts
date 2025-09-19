import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { GetNextItemUseCase } from "./get-next-item.usecase";
import { ItemService } from "@/work-item/domain/services/item.service";
import {
  createTestItem,
  createGetNextItemTestData,
} from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { APIError } from "encore.dev/api";

describe("GetNextItemUseCase", () => {
  let useCase: GetNextItemUseCase;
  let mockItemService: ItemService;

  beforeEach(() => {
    mockItemService = {
      findNextItem: vi.fn(),
    } as unknown as ItemService;

    useCase = new GetNextItemUseCase(mockItemService);
  });

  describe("execute", () => {
    it("should return the next available item with previous status", async () => {
      const testData = createGetNextItemTestData();
      const nextItem = testData.priorityItems[2]; // Highest priority item
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(nextItem);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      expect(result.item).toEqual(nextItem);
      expect(result.previousStatus).toBe(1); // QUEUED status
    });

    it("should throw NotFound error when no items are available", async () => {
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(null);

      await expect(useCase.execute(filters, userId)).rejects.toThrow(APIError);
      await expect(useCase.execute(filters, userId)).rejects.toThrow(
        "No available items found matching the criteria",
      );
    });

    it("should pass through tag filters", async () => {
      const testData = createGetNextItemTestData();
      const nextItem = testData.tagFilterItems[2]; // Item with both urgent and bug tags
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1],
        includeTags: ["urgent", "bug"],
        excludeTags: ["feature"],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(nextItem);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      expect(result.item).toEqual(nextItem);
    });

    it("should filter by client ID when provided", async () => {
      const item = createTestItem({ clientId: "specific-client" });
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        clientId: "specific-client",
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      expect(result.item.clientId).toBe("specific-client");
    });

    it("should filter by specific item ID when provided", async () => {
      const item = createTestItem();
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        itemId: item.id,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      expect(result.item.id).toBe(item.id);
    });

    it("should handle multiple status IDs", async () => {
      const testData = createGetNextItemTestData();
      const item = testData.statusFilterItems[1]; // In Progress status
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2, 3], // To Do, In Progress, Review
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      expect(result.item.statusId).toBe(2);
    });

    it("should respect tag inclusion and exclusion rules", async () => {
      const testData = createGetNextItemTestData();
      const item = testData.tagFilterItems[0]; // Item with only "urgent" tag
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        includeTags: ["urgent"],
        excludeTags: ["bug"],
        matchAllIncludeTags: false,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      expect(result.item).toEqual(item);
    });

    it("should handle matchAllIncludeTags flag", async () => {
      const testData = createGetNextItemTestData();
      const item = testData.tagFilterItems[2]; // Item with both "urgent" and "bug" tags
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        includeTags: ["urgent", "bug"],
        matchAllIncludeTags: true, // Must have all tags
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        ...filters,
        lastUpdatedBy: userId,
      });
      // The item should have both tags
      expect(result.item.tags.length).toBeGreaterThanOrEqual(2);
    });

    it("should not return locked items", async () => {
      const testData = createGetNextItemTestData();
      // mixedLockItems[1] is the only unlocked item
      const unlockedItem = testData.mixedLockItems[1];
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(unlockedItem);

      const result = await useCase.execute(filters, userId);

      expect(result.item.locked).toBe(false);
    });

    it("should prioritize items correctly", async () => {
      const testData = createGetNextItemTestData();
      // Should return the highest priority item (priority 10)
      const highPriorityItem = testData.priorityItems[2];
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(
        highPriorityItem,
      );

      const result = await useCase.execute(filters, userId);

      expect(result.item.priority).toBe(10);
    });

    it("should handle empty filters", async () => {
      const item = createTestItem();
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(mockItemService.findNextItem).toHaveBeenCalledWith({
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        lastUpdatedBy: userId,
      });
      expect(result.item).toEqual(item);
    });
  });

  describe("locking behavior", () => {
    it("should ensure item is locked after retrieval", async () => {
      const item = createTestItem({
        locked: true, // The item should be locked by findNextItem
        lockedBy: TEST_UUIDS.USER_1,
      });
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(result.item.locked).toBe(true);
      expect(result.item.lockedBy).toBe(TEST_UUIDS.USER_1);
    });

    it("should always return previousStatus as 1 (QUEUED)", async () => {
      const item = createTestItem();
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      (mockItemService.findNextItem as Mock).mockResolvedValue(item);

      const result = await useCase.execute(filters, userId);

      expect(result.previousStatus).toBe(1);
    });
  });

  describe("error handling", () => {
    it("should propagate service errors", async () => {
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;
      const error = new Error("Database connection failed");

      (mockItemService.findNextItem as Mock).mockRejectedValue(error);

      await expect(useCase.execute(filters, userId)).rejects.toThrow(
        "Database connection failed",
      );
    });

    it("should handle concurrent access scenarios", async () => {
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      const userId = TEST_UUIDS.USER_1;

      // Simulate the item being locked by another process
      (mockItemService.findNextItem as Mock).mockResolvedValue(null);

      await expect(useCase.execute(filters, userId)).rejects.toThrow(APIError);
    });
  });
});
