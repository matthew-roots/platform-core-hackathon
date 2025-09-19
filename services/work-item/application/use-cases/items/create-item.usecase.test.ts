import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { CreateItemUseCase } from "./create-item.usecase";
import { ItemService } from "@/work-item/domain/services/item.service";
import {
  createTestItem,
  createTestItemInput,
} from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { ItemStatus } from "@/db/client/enums";

describe("CreateItemUseCase", () => {
  let useCase: CreateItemUseCase;
  let mockItemService: ItemService;

  beforeEach(() => {
    mockItemService = {
      createItem: vi.fn(),
    } as unknown as ItemService;

    useCase = new CreateItemUseCase(mockItemService);
  });

  describe("execute", () => {
    it("should create a new item with valid input", async () => {
      const input = createTestItemInput();
      const expectedItem = createTestItem();

      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);

      const result = await useCase.execute(input);

      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });

    it("should create item with minimal required fields", async () => {
      const input = createTestItemInput({
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        status: ItemStatus.QUEUED,
        assignedTo: undefined,
        assignedBy: undefined,
      });
      const expectedItem = createTestItem();

      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);

      const result = await useCase.execute(input);

      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });

    it("should create item with all optional fields provided", async () => {
      const input = createTestItemInput({
        assignedTo: TEST_UUIDS.USER_2,
        assignedBy: TEST_UUIDS.USER_1,
      });
      const expectedItem = createTestItem(input);

      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);

      const result = await useCase.execute(input);

      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });

    it("should handle different project scenarios", async () => {
      const input = createTestItemInput({
        organizationId: TEST_UUIDS.generateTestId("organization", 2),
        projectId: TEST_UUIDS.generateTestId("project", 3),
      });
      const expectedItem = createTestItem({
        organizationId: input.organizationId,
        projectId: input.projectId,
      });

      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);

      const result = await useCase.execute(input);

      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result.organizationId).toBe(input.organizationId);
      expect(result.projectId).toBe(input.projectId);
    });

    it("should propagate service errors", async () => {
      const input = createTestItemInput();
      const error = new Error("Database connection failed");

      (mockItemService.createItem as Mock).mockRejectedValue(error);

      await expect(useCase.execute(input)).rejects.toThrow(
        "Database connection failed",
      );
      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
    });

    it("should handle domain-specific errors", async () => {
      const input = createTestItemInput();
      const domainError = new Error("Invalid status transition");

      (mockItemService.createItem as Mock).mockRejectedValue(domainError);

      await expect(useCase.execute(input)).rejects.toThrow(
        "Invalid status transition",
      );
    });


    it("should handle null and undefined fields properly", async () => {
      const input = createTestItemInput({
        deletedAt: null,
        assignedTo: undefined,
      });
      const expectedItem = createTestItem({
        assignedTo: TEST_UUIDS.USER_1, // Service may set defaults
      });

      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);

      const result = await useCase.execute(input);

      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });
  });
});
