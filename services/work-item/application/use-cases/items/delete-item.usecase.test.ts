import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { DeleteItemUseCase } from "./delete-item.usecase";
import { ItemService } from "@/work-item/domain/services/item.service";
import { TEST_ITEM_IDS } from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { APIError, ErrCode } from "encore.dev/api";
import { ItemNotFoundError } from "@/work-item/domain/errors";

describe("DeleteItemUseCase", () => {
  let useCase: DeleteItemUseCase;
  let mockItemService: ItemService;

  beforeEach(() => {
    mockItemService = {
      deleteItem: vi.fn(),
    } as unknown as ItemService;

    useCase = new DeleteItemUseCase(mockItemService);
  });

  describe("execute", () => {
    it("should delete an existing item successfully", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      (mockItemService.deleteItem as Mock).mockResolvedValue(undefined);

      await useCase.execute(itemId, organizationId);

      expect(mockItemService.deleteItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
      );
    });

    it("should handle ItemNotFoundError from service", async () => {
      const itemId = "non-existent-id";
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const notFoundError = new ItemNotFoundError(itemId, organizationId);

      (mockItemService.deleteItem as Mock).mockRejectedValue(notFoundError);

      // ItemNotFoundError extends APIError, so it should be preserved
      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        ItemNotFoundError,
      );
      expect(mockItemService.deleteItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
      );
    });

    it("should convert generic errors to NotFound APIError", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const genericError = new Error("Database connection failed");

      (mockItemService.deleteItem as Mock).mockRejectedValue(genericError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        APIError,
      );
      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        `Item with ID ${itemId} not found`,
      );
    });

    it("should preserve existing APIErrors", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const apiError = new APIError(
        ErrCode.InvalidArgument,
        "Invalid item state",
      );

      (mockItemService.deleteItem as Mock).mockRejectedValue(apiError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        apiError,
      );
      expect(mockItemService.deleteItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
      );
    });

    it("should handle deletion with different organization IDs", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_2;
      const organizationId = TEST_UUIDS.generateTestId("organization", 2);

      (mockItemService.deleteItem as Mock).mockResolvedValue(undefined);

      await useCase.execute(itemId, organizationId);

      expect(mockItemService.deleteItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
      );
    });

    it("should handle organization isolation violations", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const wrongOrganizationId = TEST_UUIDS.generateTestId("organization", 99);
      const notFoundError = new ItemNotFoundError(itemId, wrongOrganizationId);

      (mockItemService.deleteItem as Mock).mockRejectedValue(notFoundError);

      await expect(
        useCase.execute(itemId, wrongOrganizationId),
      ).rejects.toThrow(ItemNotFoundError);
    });

    it("should handle concurrent deletion attempts", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const concurrencyError = new Error("Item already deleted");

      (mockItemService.deleteItem as Mock).mockRejectedValue(concurrencyError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        APIError,
      );
      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        `Item with ID ${itemId} not found`,
      );
    });

    it("should handle database connectivity issues", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const dbError = new Error("Connection timeout");

      (mockItemService.deleteItem as Mock).mockRejectedValue(dbError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        APIError,
      );
    });

    it("should handle locked item deletion attempts", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_LOCKED;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const lockError = new APIError(
        ErrCode.FailedPrecondition,
        "Cannot delete locked item",
      );

      (mockItemService.deleteItem as Mock).mockRejectedValue(lockError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        lockError,
      );
    });

    it("should handle permission denied scenarios", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const permissionError = new APIError(
        ErrCode.PermissionDenied,
        "Insufficient permissions",
      );

      (mockItemService.deleteItem as Mock).mockRejectedValue(permissionError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        permissionError,
      );
    });

    it("should handle soft deletion scenarios", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      // Assuming soft deletion doesn't throw but marks as deleted
      (mockItemService.deleteItem as Mock).mockResolvedValue(undefined);

      await useCase.execute(itemId, organizationId);

      expect(mockItemService.deleteItem).toHaveBeenCalledWith(
        itemId,
        organizationId,
      );
    });

    it("should handle multiple deletion requests for same item", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      // First deletion succeeds
      (mockItemService.deleteItem as Mock)
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new ItemNotFoundError(itemId, organizationId));

      await useCase.execute(itemId, organizationId);

      // Second deletion should fail with not found
      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        ItemNotFoundError,
      );
    });

    it("should handle validation errors from service", async () => {
      const itemId = "invalid-id";
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const validationError = new APIError(
        ErrCode.InvalidArgument,
        "Invalid item ID format",
      );

      (mockItemService.deleteItem as Mock).mockRejectedValue(validationError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        validationError,
      );
    });

    it("should handle service timeouts", async () => {
      const itemId = TEST_ITEM_IDS.ITEM_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const timeoutError = new Error("Operation timeout");

      (mockItemService.deleteItem as Mock).mockRejectedValue(timeoutError);

      await expect(useCase.execute(itemId, organizationId)).rejects.toThrow(
        APIError,
      );
    });
  });
});
