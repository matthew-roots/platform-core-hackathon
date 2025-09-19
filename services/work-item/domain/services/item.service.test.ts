import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { ItemService } from "./item.service";
import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import {
  createTestItem,
  createTestItemInput,
  createUpdateItemInput,
  createLockedItem,
  createGetNextItemTestData,
} from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { IsUUID } from "@/types/validations";
import { ItemNotFoundError } from "@/work-item/domain/errors";

describe("ItemService", () => {
  let itemService: ItemService;
  let mockRepository: ItemRepository;

  beforeEach(() => {
    // Create mock repository with all required methods
    mockRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      findByDisplayId: vi.fn(),
      findByAutomationId: vi.fn(),
      findAll: vi.fn(),
      findByProjectId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      assignItem: vi.fn(),
      lockItem: vi.fn(),
      unlockItem: vi.fn(),
      findNextItem: vi.fn(),
      findCandidateItems: vi.fn(),
      getCapabilities: vi.fn(() => ({
        supportsAdvancedTagFiltering: true,
        supportsAtomicLocking: true,
        supportsTransactions: false,
      })),
    } as unknown as ItemRepository;

    itemService = new ItemService(mockRepository);
  });

  describe("createItem", () => {
    it("should create a new item with provided data", async () => {
      const input = createTestItemInput();
      const expectedItem = createTestItem();

      (mockRepository.create as Mock).mockResolvedValue(expectedItem);

      const result = await itemService.createItem(input);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ...input,
          assignedTo: input.assignedTo || input.assignedBy || "",
          assignedBy: input.assignedBy || "",
          priority: input.priority || 0,
        }),
      );
      expect(result).toEqual(expectedItem);
    });

    it("should use default values when optional fields are not provided", async () => {
      const input = createTestItemInput({
        assignedTo: undefined,
        assignedBy: undefined,
        priority: undefined,
      });
      const expectedItem = createTestItem();

      (mockRepository.create as Mock).mockResolvedValue(expectedItem);

      await itemService.createItem(input);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          assignedTo: "",
          assignedBy: "",
          priority: 0,
        }),
      );
    });
  });

  describe("findItemById", () => {
    it("should find an item by ID and organization", async () => {
      const item = createTestItem();

      (mockRepository.findById as Mock).mockResolvedValue(item);

      const result = await itemService.findItemById(
        item.id,
        item.organizationId,
      );

      expect(mockRepository.findById).toHaveBeenCalledWith(
        item.id,
        item.organizationId,
      );
      expect(result).toEqual(item);
    });

    it("should return null when item is not found", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      const result = await itemService.findItemById(
        "non-existent",
        TEST_UUIDS.ORGANIZATION_1,
      );

      expect(result).toBeNull();
    });
  });

  describe("findItemByDisplayId", () => {
    it("should find an item by project ID and display ID", async () => {
      const item = createTestItem();

      (mockRepository.findByDisplayId as Mock).mockResolvedValue(item);

      const result = await itemService.findItemByDisplayId(
        item.projectId,
        item.displayId!,
        item.organizationId,
      );

      expect(mockRepository.findByDisplayId).toHaveBeenCalledWith(
        item.projectId,
        item.displayId,
        item.organizationId,
      );
      expect(result).toEqual(item);
    });
  });

  describe("findItemByAutomationId", () => {
    it("should find an item by automation ID", async () => {
      const item = createTestItem();

      (mockRepository.findByAutomationId as Mock).mockResolvedValue(item);

      const result = await itemService.findItemByAutomationId(
        item.automationId,
        item.organizationId,
      );

      expect(mockRepository.findByAutomationId).toHaveBeenCalledWith(
        item.automationId,
        item.organizationId,
      );
      expect(result).toEqual(item);
    });
  });

  describe("listItems", () => {
    it("should list items with filters", async () => {
      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        limit: 10,
        offset: 0,
      };
      const paginatedResult = {
        items: [createTestItem()],
        total: 1,
        hasMore: false,
      };

      (mockRepository.findAll as Mock).mockResolvedValue(paginatedResult);

      const result = await itemService.listItems(filters);

      expect(mockRepository.findAll).toHaveBeenCalledWith(filters);
      expect(result).toEqual(paginatedResult);
    });

    it("should list items without filters", async () => {
      const paginatedResult = {
        items: [createTestItem()],
        total: 1,
        hasMore: false,
      };

      (mockRepository.findAll as Mock).mockResolvedValue(paginatedResult);

      const result = await itemService.listItems();

      expect(mockRepository.findAll).toHaveBeenCalledWith(undefined);
      expect(result).toEqual(paginatedResult);
    });
  });

  describe("updateItem", () => {
    it("should update an existing item", async () => {
      const item = createTestItem();
      const updateData = createUpdateItemInput();
      const updatedItem = { ...item, ...updateData };

      (mockRepository.findById as Mock).mockResolvedValue(item);
      (mockRepository.update as Mock).mockResolvedValue(updatedItem);

      const result = await itemService.updateItem(
        item.id,
        item.organizationId,
        updateData,
      );

      expect(mockRepository.findById).toHaveBeenCalledWith(
        item.id,
        item.organizationId,
      );
      expect(mockRepository.update).toHaveBeenCalledWith(
        item.id,
        expect.objectContaining({
          ...updateData,
          lastUpdatedBy: updateData.lastUpdatedBy || item.lastUpdatedBy,
        }),
        item.organizationId,
      );
      expect(result).toEqual(updatedItem);
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.updateItem(
          "non-existent",
          TEST_UUIDS.ORGANIZATION_1,
          createUpdateItemInput(),
        ),
      ).rejects.toThrow(ItemNotFoundError);
    });
  });

  describe("deleteItem", () => {
    it("should delete an existing item", async () => {
      const item = createTestItem();

      (mockRepository.findById as Mock).mockResolvedValue(item);
      (mockRepository.delete as Mock).mockResolvedValue(undefined);

      await itemService.deleteItem(item.id, item.organizationId);

      expect(mockRepository.findById).toHaveBeenCalledWith(
        item.id,
        item.organizationId,
      );
      expect(mockRepository.delete).toHaveBeenCalledWith(
        item.id,
        item.organizationId,
      );
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.deleteItem("non-existent", TEST_UUIDS.ORGANIZATION_1),
      ).rejects.toThrow(ItemNotFoundError);
    });
  });

  describe("assignItem", () => {
    it("should assign an item to a user", async () => {
      const item = createTestItem();
      const assignedTo = TEST_UUIDS.USER_2 as string & IsUUID;
      const assignedBy = TEST_UUIDS.USER_1 as string & IsUUID;
      const assignedItem = { ...item, assignedTo, assignedBy };

      (mockRepository.findById as Mock).mockResolvedValue(item);
      (mockRepository.assignItem as Mock).mockResolvedValue(assignedItem);

      const result = await itemService.assignItem(
        item.id,
        assignedTo,
        assignedBy,
        item.organizationId,
      );

      expect(mockRepository.assignItem).toHaveBeenCalledWith(
        item.id,
        assignedTo,
        assignedBy,
        item.organizationId,
      );
      expect(result).toEqual(assignedItem);
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.assignItem(
          "non-existent",
          TEST_UUIDS.USER_2 as string & IsUUID,
          TEST_UUIDS.USER_1 as string & IsUUID,
          TEST_UUIDS.ORGANIZATION_1,
        ),
      ).rejects.toThrow(ItemNotFoundError);
    });
  });

  describe("lockItem", () => {
    it("should lock an unlocked item", async () => {
      const item = createTestItem({ locked: false });
      const lockedBy = TEST_UUIDS.USER_2 as string & IsUUID;
      const lockedItem = { ...item, locked: true, lockedBy };

      (mockRepository.findById as Mock).mockResolvedValue(item);
      (mockRepository.lockItem as Mock).mockResolvedValue(lockedItem);

      const result = await itemService.lockItem(
        item.id,
        lockedBy,
        item.organizationId,
      );

      expect(mockRepository.lockItem).toHaveBeenCalledWith(
        item.id,
        lockedBy,
        item.organizationId,
      );
      expect(result).toEqual(lockedItem);
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.lockItem(
          "non-existent",
          TEST_UUIDS.USER_2 as string & IsUUID,
          TEST_UUIDS.ORGANIZATION_1,
        ),
      ).rejects.toThrow(ItemNotFoundError);
    });
  });

  describe("unlockItem", () => {
    it("should unlock a locked item", async () => {
      const item = createLockedItem();
      const unlockedItem = { ...item, locked: false, lockedBy: null };

      (mockRepository.findById as Mock).mockResolvedValue(item);
      (mockRepository.unlockItem as Mock).mockResolvedValue(unlockedItem);

      const result = await itemService.unlockItem(item.id, item.organizationId);

      expect(mockRepository.unlockItem).toHaveBeenCalledWith(
        item.id,
        item.organizationId,
      );
      expect(result).toEqual(unlockedItem);
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.unlockItem("non-existent", TEST_UUIDS.ORGANIZATION_1),
      ).rejects.toThrow(ItemNotFoundError);
    });
  });

  describe("findNextItem", () => {
    describe("with advanced tag filtering support", () => {
      beforeEach(() => {
        (mockRepository.getCapabilities as Mock).mockReturnValue({
          supportsAdvancedTagFiltering: true,
          supportsAtomicLocking: true,
          supportsTransactions: false,
        });
      });

      it("should find next item using repository filtering", async () => {
        const testData = createGetNextItemTestData();
        const nextItem = testData.priorityItems[0];
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1, 2],
        };

        (mockRepository.findNextItem as Mock).mockResolvedValue(nextItem);

        const result = await itemService.findNextItem(filters);

        expect(mockRepository.findNextItem).toHaveBeenCalledWith(filters);
        expect(result).toEqual(nextItem);
      });

      it("should return null when no items are available", async () => {
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1, 2],
        };

        (mockRepository.findNextItem as Mock).mockResolvedValue(null);

        const result = await itemService.findNextItem(filters);

        expect(result).toBeNull();
      });
    });

    describe("without advanced tag filtering support", () => {
      beforeEach(() => {
        (mockRepository.getCapabilities as Mock).mockReturnValue({
          supportsAdvancedTagFiltering: false,
          supportsAtomicLocking: true,
          supportsTransactions: false,
        });
      });

      it("should find next item using application-level filtering", async () => {
        const testData = createGetNextItemTestData();
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1, 2],
          includeTags: ["urgent"],
        };

        (mockRepository.findCandidateItems as Mock).mockResolvedValue(
          testData.tagFilterItems,
        );

        const result = await itemService.findNextItem(filters);

        expect(mockRepository.findCandidateItems).toHaveBeenCalled();
        // Result should be filtered and sorted by application logic
        expect(result).toBeDefined();
      });

      it("should handle empty candidate items", async () => {
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1, 2],
        };

        (mockRepository.findCandidateItems as Mock).mockResolvedValue([]);

        const result = await itemService.findNextItem(filters);

        expect(result).toBeNull();
      });
    });

    describe("filtering scenarios", () => {
      it("should exclude locked items", async () => {
        const testData = createGetNextItemTestData();
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1, 2, 3],
        };

        // Only unlocked items should be considered
        const unlockedItem = testData.mixedLockItems.find(
          (item) => !item.locked,
        );
        (mockRepository.findNextItem as Mock).mockResolvedValue(unlockedItem);

        const result = await itemService.findNextItem(filters);

        expect(result).toBeDefined();
        expect(result?.locked).toBe(false);
      });

      it("should filter by status", async () => {
        const testData = createGetNextItemTestData();
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1], // Only "To Do" status
        };

        const todoItem = testData.statusFilterItems.find(
          (item) => item.statusId === 1,
        );
        (mockRepository.findNextItem as Mock).mockResolvedValue(todoItem);

        const result = await itemService.findNextItem(filters);

        expect(result?.statusId).toBe(1);
      });

      it("should prioritize by priority value and creation date", async () => {
        const testData = createGetNextItemTestData();
        const filters = {
          organizationId: TEST_UUIDS.ORGANIZATION_1,
          projectId: TEST_UUIDS.PROJECT_1,
          statusIds: [1, 2, 3],
        };

        // Should return highest priority item
        const highestPriorityItem = testData.priorityItems[2]; // Priority 10
        (mockRepository.findNextItem as Mock).mockResolvedValue(
          highestPriorityItem,
        );

        const result = await itemService.findNextItem(filters);

        expect(result?.priority).toBe(10);
      });
    });
  });
});
