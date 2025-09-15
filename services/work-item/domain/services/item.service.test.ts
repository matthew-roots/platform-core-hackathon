import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { ItemService } from "./item.service";
import { ItemRepository } from "@/work-item/domain/ports/repositories/item.repository";
import {
  createTestItem,
  createTestItemInput,
  createUpdateItemInput,
} from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { IsUUID } from "@/types/validations";
import { ItemNotFoundError } from "@/work-item/domain/errors";
import { ItemStatus } from "@/db/client/enums";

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
        }),
      );
      expect(result).toEqual(expectedItem);
    });

    it("should use default values when optional fields are not provided", async () => {
      const input = createTestItemInput({
        assignedTo: undefined,
        assignedBy: undefined,
      });
      const expectedItem = createTestItem();

      (mockRepository.create as Mock).mockResolvedValue(expectedItem);

      await itemService.createItem(input);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          assignedTo: "",
          assignedBy: "",
        }),
      );
    });
  });

  describe("findItemById", () => {
    it("should find an item by ID and tenant", async () => {
      const item = createTestItem();

      (mockRepository.findById as Mock).mockResolvedValue(item);

      const result = await itemService.findItemById(item.id, item.tenantId);

      expect(mockRepository.findById).toHaveBeenCalledWith(
        item.id,
        item.tenantId,
      );
      expect(result).toEqual(item);
    });

    it("should return null when item is not found", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      const result = await itemService.findItemById(
        "non-existent",
        TEST_UUIDS.TENANT_1,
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
        item.tenantId,
      );

      expect(mockRepository.findByDisplayId).toHaveBeenCalledWith(
        item.projectId,
        item.displayId,
        item.tenantId,
      );
      expect(result).toEqual(item);
    });
  });


  describe("listItems", () => {
    it("should list items with filters", async () => {
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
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
        item.tenantId,
        updateData,
      );

      expect(mockRepository.findById).toHaveBeenCalledWith(
        item.id,
        item.tenantId,
      );
      expect(mockRepository.update).toHaveBeenCalledWith(
        item.id,
        expect.objectContaining({
          ...updateData,
          lastUpdatedBy: updateData.lastUpdatedBy || item.lastUpdatedBy,
        }),
        item.tenantId,
      );
      expect(result).toEqual(updatedItem);
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.updateItem(
          "non-existent",
          TEST_UUIDS.TENANT_1,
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

      await itemService.deleteItem(item.id, item.tenantId);

      expect(mockRepository.findById).toHaveBeenCalledWith(
        item.id,
        item.tenantId,
      );
      expect(mockRepository.delete).toHaveBeenCalledWith(
        item.id,
        item.tenantId,
      );
    });

    it("should throw ItemNotFoundError when item doesn't exist", async () => {
      (mockRepository.findById as Mock).mockResolvedValue(null);

      await expect(
        itemService.deleteItem("non-existent", TEST_UUIDS.TENANT_1),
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
        item.tenantId,
      );

      expect(mockRepository.assignItem).toHaveBeenCalledWith(
        item.id,
        assignedTo,
        assignedBy,
        item.tenantId,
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
          TEST_UUIDS.TENANT_1,
        ),
      ).rejects.toThrow(ItemNotFoundError);
    });
  });
});
