import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { CreateItemUseCase } from "./create-item.usecase";
import { ItemService } from "../../../domain/services/item.service";
import { createTestItem, createTestItemInput } from "../../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "../../../../../../tests/utils/uuid-helpers";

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
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: 1,
        automationId: undefined,
        clientId: undefined,
        data: undefined,
        assignedTo: undefined,
        assignedBy: undefined,
        priority: undefined,
      });
      const expectedItem = createTestItem();
      
      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);
      
      const result = await useCase.execute(input);
      
      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });

    it("should create item with all optional fields provided", async () => {
      const input = createTestItemInput({
        automationId: TEST_UUIDS.generateTestId("automation", 1),
        clientId: "test-client-123",
        data: { customField: "value", nested: { data: true } },
        assignedTo: TEST_UUIDS.USER_2,
        assignedBy: TEST_UUIDS.USER_1,
        priority: 8,
        nextReviewDate: new Date("2024-12-31"),
      });
      const expectedItem = createTestItem(input);
      
      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);
      
      const result = await useCase.execute(input);
      
      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });

    it("should handle different project scenarios", async () => {
      const input = createTestItemInput({
        tenantId: TEST_UUIDS.generateTestId("tenant", 2),
        projectId: TEST_UUIDS.generateTestId("project", 3),
      });
      const expectedItem = createTestItem({
        tenantId: input.tenantId,
        projectId: input.projectId,
      });
      
      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);
      
      const result = await useCase.execute(input);
      
      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result.tenantId).toBe(input.tenantId);
      expect(result.projectId).toBe(input.projectId);
    });

    it("should propagate service errors", async () => {
      const input = createTestItemInput();
      const error = new Error("Database connection failed");
      
      (mockItemService.createItem as Mock).mockRejectedValue(error);
      
      await expect(useCase.execute(input)).rejects.toThrow("Database connection failed");
      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
    });

    it("should handle domain-specific errors", async () => {
      const input = createTestItemInput();
      const domainError = new Error("Invalid status transition");
      
      (mockItemService.createItem as Mock).mockRejectedValue(domainError);
      
      await expect(useCase.execute(input)).rejects.toThrow("Invalid status transition");
    });

    it("should handle complex data structures", async () => {
      const complexData = {
        workflow: {
          steps: ["validate", "process", "complete"],
          currentStep: 0,
        },
        metadata: {
          source: "api",
          timestamp: "2024-01-01T00:00:00Z",
          version: "1.0",
        },
        customFields: {
          field1: "string value",
          field2: 42,
          field3: true,
          field4: ["array", "of", "values"],
        },
      };
      
      const input = createTestItemInput({ data: complexData });
      const expectedItem = createTestItem({ data: complexData });
      
      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);
      
      const result = await useCase.execute(input);
      
      expect(result.data).toEqual(complexData);
    });

    it("should handle null and undefined fields properly", async () => {
      const input = createTestItemInput({
        nextReviewDate: null,
        deletedAt: null,
        assignedTo: undefined,
        clientId: undefined,
      });
      const expectedItem = createTestItem({
        nextReviewDate: null,
        assignedTo: TEST_UUIDS.USER_1, // Service may set defaults
      });
      
      (mockItemService.createItem as Mock).mockResolvedValue(expectedItem);
      
      const result = await useCase.execute(input);
      
      expect(mockItemService.createItem).toHaveBeenCalledWith(input);
      expect(result).toEqual(expectedItem);
    });
  });
});