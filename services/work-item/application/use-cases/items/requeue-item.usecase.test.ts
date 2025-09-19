import { describe, it, expect, vi, beforeEach, Mock } from "vitest";
import { RequeueItemUseCase } from "./requeue-item.usecase";
import { ItemService } from "@/work-item/domain/services/item.service";
import {
  createTestItem,
  TEST_AUTOMATION_IDS,
} from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { APIError } from "encore.dev/api";
import { WorkItemStatus } from "@roots-ai/platform-types/work-item-status";

describe("RequeueItemUseCase", () => {
  let useCase: RequeueItemUseCase;
  let mockItemService: ItemService;

  beforeEach(() => {
    mockItemService = {
      findItemByAutomationId: vi.fn(),
      createItem: vi.fn(),
    } as unknown as ItemService;

    useCase = new RequeueItemUseCase(mockItemService);
  });

  describe("execute", () => {
    it("should requeue an existing item successfully", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const existingItem = createTestItem({
        automationId,
        statusId: 4, // Completed status
        statusName: "Done",
        priority: 7,
        data: { workflow: "test", step: 3 },
      });
      const newItem = createTestItem({
        id: TEST_UUIDS.generateTestId("item", 99),
        automationId,
        statusId: WorkItemStatus.QUEUED,
        statusName: "Queued",
        priority: 7,
        data: { workflow: "test", step: 3 },
      });

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockResolvedValue(newItem);

      const result = await useCase.execute(automationId, organizationId);

      expect(mockItemService.findItemByAutomationId).toHaveBeenCalledWith(
        automationId,
        organizationId,
      );
      expect(mockItemService.createItem).toHaveBeenCalledWith({
        organizationId: existingItem.organizationId,
        projectId: existingItem.projectId,
        automationId: existingItem.automationId,
        clientId: existingItem.clientId,
        priority: existingItem.priority,
        statusId: WorkItemStatus.QUEUED,
        data: existingItem.data,
        assignedBy: existingItem.assignedBy,
      });
      expect(result).toEqual(newItem);
      expect(result.statusId).toBe(WorkItemStatus.QUEUED);
    });

    it("should throw NotFound error when original item doesn't exist", async () => {
      const automationId = "non-existent-automation";
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(null);

      await expect(
        useCase.execute(automationId, organizationId),
      ).rejects.toThrow(APIError);
      await expect(
        useCase.execute(automationId, organizationId),
      ).rejects.toThrow(`Item with automation ID ${automationId} not found`);

      expect(mockItemService.findItemByAutomationId).toHaveBeenCalledWith(
        automationId,
        organizationId,
      );
      expect(mockItemService.createItem).not.toHaveBeenCalled();
    });

    it("should preserve original item data when requeuing", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_2;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const complexData = {
        workflow: {
          steps: ["validate", "process", "complete"],
          currentStep: 2,
        },
        metadata: {
          source: "api",
          timestamp: "2024-01-01T00:00:00Z",
          retries: 2,
        },
        customFields: {
          field1: "preserved value",
          field2: 42,
          field3: true,
        },
      };

      const existingItem = createTestItem({
        automationId,
        data: complexData,
        statusId: 5, // Failed status
      });
      const requeuedItem = createTestItem({
        id: TEST_UUIDS.generateTestId("item", 100),
        automationId,
        data: complexData,
        statusId: WorkItemStatus.QUEUED,
      });

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockResolvedValue(requeuedItem);

      const result = await useCase.execute(automationId, organizationId);

      expect(result.data).toEqual(complexData);
    });

    it("should preserve priority from original item", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const highPriority = 10;

      const existingItem = createTestItem({
        automationId,
        priority: highPriority,
      });
      const requeuedItem = createTestItem({
        automationId,
        priority: highPriority,
        statusId: WorkItemStatus.QUEUED,
      });

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockResolvedValue(requeuedItem);

      const result = await useCase.execute(automationId, organizationId);

      expect(result.priority).toBe(highPriority);
    });

    it("should preserve project and organization context", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.generateTestId("organization", 2);
      const projectId = TEST_UUIDS.generateTestId("project", 3);

      const existingItem = createTestItem({
        automationId,
        organizationId,
        projectId,
      });
      const requeuedItem = createTestItem({
        automationId,
        organizationId,
        projectId,
        statusId: WorkItemStatus.QUEUED,
      });

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockResolvedValue(requeuedItem);

      const result = await useCase.execute(automationId, organizationId);

      expect(result.organizationId).toBe(organizationId);
      expect(result.projectId).toBe(projectId);
    });

    it("should handle requeuing with client ID", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const clientId = "specific-client-123";

      const existingItem = createTestItem({
        automationId,
        clientId,
      });
      const requeuedItem = createTestItem({
        automationId,
        clientId,
        statusId: WorkItemStatus.QUEUED,
      });

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockResolvedValue(requeuedItem);

      const result = await useCase.execute(automationId, organizationId);

      expect(result.clientId).toBe(clientId);
    });

    it("should preserve assignedBy from original item", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const originalAssignedBy = TEST_UUIDS.USER_2;

      const existingItem = createTestItem({
        automationId,
        assignedBy: originalAssignedBy,
      });
      const requeuedItem = createTestItem({
        automationId,
        assignedBy: originalAssignedBy,
        statusId: WorkItemStatus.QUEUED,
      });

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockResolvedValue(requeuedItem);

      const result = await useCase.execute(automationId, organizationId);

      expect(result.assignedBy).toBe(originalAssignedBy);
    });

    it("should handle errors during item creation", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const existingItem = createTestItem({ automationId });
      const creationError = new Error("Database constraint violation");

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
        existingItem,
      );
      (mockItemService.createItem as Mock).mockRejectedValue(creationError);

      await expect(
        useCase.execute(automationId, organizationId),
      ).rejects.toThrow("Database constraint violation");
    });

    it("should handle organization isolation in lookup", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const wrongOrganizationId = TEST_UUIDS.generateTestId("organization", 99);

      (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(null);

      await expect(
        useCase.execute(automationId, wrongOrganizationId),
      ).rejects.toThrow(APIError);

      expect(mockItemService.findItemByAutomationId).toHaveBeenCalledWith(
        automationId,
        wrongOrganizationId,
      );
    });

    it("should handle service errors during lookup", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;
      const lookupError = new Error("Database connection failed");

      (mockItemService.findItemByAutomationId as Mock).mockRejectedValue(
        lookupError,
      );

      await expect(
        useCase.execute(automationId, organizationId),
      ).rejects.toThrow("Database connection failed");
    });

    it("should reset status to QUEUED regardless of original status", async () => {
      const automationId = TEST_AUTOMATION_IDS.AUTOMATION_1;
      const organizationId = TEST_UUIDS.ORGANIZATION_1;

      const statusScenarios = [
        { original: 2, name: "In Progress" },
        { original: 3, name: "Review" },
        { original: 4, name: "Done" },
        { original: 5, name: "Failed" },
      ];

      for (const scenario of statusScenarios) {
        const existingItem = createTestItem({
          automationId,
          statusId: scenario.original,
          statusName: scenario.name,
        });
        const requeuedItem = createTestItem({
          automationId,
          statusId: WorkItemStatus.QUEUED,
          statusName: "Queued",
        });

        (mockItemService.findItemByAutomationId as Mock).mockResolvedValue(
          existingItem,
        );
        (mockItemService.createItem as Mock).mockResolvedValue(requeuedItem);

        const result = await useCase.execute(automationId, organizationId);

        expect(result.statusId).toBe(WorkItemStatus.QUEUED);
      }
    });
  });
});
