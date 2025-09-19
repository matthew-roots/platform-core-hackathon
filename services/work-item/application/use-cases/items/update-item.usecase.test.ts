import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { UpdateItemUseCase } from "./update-item.usecase";
import { ItemService } from "@/work-item/domain/services/item.service";
import {
  createTestItem,
  createUpdateItemInput,
  TEST_ITEM_IDS,
} from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { APIError } from "encore.dev/api";

describe("UpdateItemUseCase", () => {
  let useCase: UpdateItemUseCase;
  let mockItemService: ItemService;

  beforeEach(() => {
    mockItemService = {
      updateItem: vi.fn(),
    } as unknown as ItemService;

    useCase = new UpdateItemUseCase(mockItemService);
  });

  describe("execute", () => {
    it("should update an existing item successfully", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updateData = createUpdateItemInput();
      const updatedItem = createTestItem({ ...updateData, id: itemId });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(mockItemService.updateItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
        updateData,
      );
      expect(result).toEqual(updatedItem);
    });

    it("should throw NotFound error when item doesn't exist", async () => {
      const itemId = "non-existent-id";
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updateData = createUpdateItemInput();

      (mockItemService.updateItem as Mock).mockResolvedValue(null);

      await expect(
        useCase.execute(itemId, organizationId, updateData),
      ).rejects.toThrow(APIError);
      await expect(
        useCase.execute(itemId, organizationId, updateData),
      ).rejects.toThrow(`Item with ID ${itemId} not found`);
    });

    it("should update item with partial data", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_2;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updateData = createUpdateItemInput({
        priority: 9,
        // Only updating priority
        data: undefined,
        statusId: undefined,
        assignedTo: undefined,
      });
      const updatedItem = createTestItem({
        id: itemId,
        priority: 9,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(mockItemService.updateItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
        updateData,
      );
      expect(result.priority).toBe(9);
    });

    it("should update item status", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updateData = createUpdateItemInput({
        statusId: 3,
        statusName: "Review",
      });
      const updatedItem = createTestItem({
        id: itemId,
        statusId: 3,
        statusName: "Review",
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.statusId).toBe(3);
      expect(result.statusName).toBe("Review");
    });

    it("should update item assignment", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const newAssignee = TEST_UUIDS.USER_2;
      const assignedBy = TEST_UUIDS.USER_1;

      const updateData = createUpdateItemInput({
        assignedTo: newAssignee,
        assignedBy: assignedBy,
      });
      const updatedItem = createTestItem({
        id: itemId,
        assignedTo: newAssignee,
        assignedBy: assignedBy,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.assignedTo).toBe(newAssignee);
      expect(result.assignedBy).toBe(assignedBy);
    });

    it("should update item locking status", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const lockedBy = TEST_UUIDS.USER_2;

      const updateData = createUpdateItemInput({
        locked: true,
        lockedBy: lockedBy,
      });
      const updatedItem = createTestItem({
        id: itemId,
        locked: true,
        lockedBy: lockedBy,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.locked).toBe(true);
      expect(result.lockedBy).toBe(lockedBy);
    });

    it("should update item data field", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const newData = {
        workflow: { status: "updated", step: 2 },
        metadata: { lastModified: "2024-01-01" },
      };

      const updateData = createUpdateItemInput({ data: newData });
      const updatedItem = createTestItem({
        id: itemId,
        data: newData,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.data).toEqual(newData);
    });

    it("should update item attempts count", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      const updateData = createUpdateItemInput({ attempts: 3 });
      const updatedItem = createTestItem({
        id: itemId,
        attempts: 3,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.attempts).toBe(3);
    });

    it("should update next review date", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const reviewDate = new Date("2024-12-31");

      const updateData = createUpdateItemInput({
        nextReviewDate: reviewDate,
      });
      const updatedItem = createTestItem({
        id: itemId,
        nextReviewDate: reviewDate,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.nextReviewDate).toEqual(reviewDate);
    });

    it("should clear next review date when set to null", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      const updateData = createUpdateItemInput({
        nextReviewDate: null,
      });
      const updatedItem = createTestItem({
        id: itemId,
        nextReviewDate: null,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.nextReviewDate).toBeNull();
    });

    it("should handle service errors", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updateData = createUpdateItemInput();
      const error = new Error("Database error");

      (mockItemService.updateItem as Mock).mockRejectedValue(error);

      await expect(
        useCase.execute(itemId, organizationId, updateData),
      ).rejects.toThrow("Database error");
    });

    it("should handle concurrency conflicts", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updateData = createUpdateItemInput();
      const concurrencyError = new Error("Item was modified by another user");

      (mockItemService.updateItem as Mock).mockRejectedValue(concurrencyError);

      await expect(
        useCase.execute(itemId, organizationId, updateData),
      ).rejects.toThrow("Item was modified by another user");
    });

    it("should handle organization isolation", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const differentOrganizationId = TEST_UUIDS.generateTestId(
        "organization",
        99,
      );
      const updateData = createUpdateItemInput();

      (mockItemService.updateItem as Mock).mockResolvedValue(null);

      await expect(
        useCase.execute(itemId, differentOrganizationId, updateData),
      ).rejects.toThrow(APIError);
    });

    it("should track who performed the update", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const updatedBy = TEST_UUIDS.USER_2;

      const updateData = createUpdateItemInput({
        lastUpdatedBy: updatedBy,
      });
      const updatedItem = createTestItem({
        id: itemId,
        lastUpdatedBy: updatedBy,
      });

      (mockItemService.updateItem as Mock).mockResolvedValue(updatedItem);

      const result = await useCase.execute(itemId, organizationId, updateData);

      expect(result.lastUpdatedBy).toBe(updatedBy);
    });
  });
});
