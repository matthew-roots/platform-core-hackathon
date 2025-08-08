import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { CosmosItemRepository } from "./cosmos-item.repository";
import { cosmosTestHelper } from "../../../tests/utils/cosmos-test-helpers";
import { createTestItem, TEST_AUTOMATION_IDS } from "../../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "../../../../../../tests/utils/uuid-helpers";
import { WorkItemStatus } from "../../../../../../types/work-item-status";

describe("CosmosItemRepository Integration Tests", () => {
  let repository: CosmosItemRepository;

  beforeAll(async () => {
    await cosmosTestHelper.setup();
    repository = new CosmosItemRepository(cosmosTestHelper.getClient(), "test-work-items");
  });

  afterAll(async () => {
    await cosmosTestHelper.cleanup();
  });

  beforeEach(async () => {
    await cosmosTestHelper.cleanup();
  });

  describe("create", () => {
    it("should create a new item with auto-generated display ID", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        automationId: TEST_AUTOMATION_IDS.AUTOMATION_1,
        statusId: WorkItemStatus.QUEUED,
        priority: 5,
        data: { workflow: "test", step: 1 },
        assignedBy: TEST_UUIDS.USER_1,
      };

      const result = await repository.create(createInput);

      expect(result.id).toBeDefined();
      expect(result.tenantId).toBe(TEST_UUIDS.TENANT_1);
      expect(result.projectId).toBe(TEST_UUIDS.PROJECT_1);
      expect(result.automationId).toBe(TEST_AUTOMATION_IDS.AUTOMATION_1);
      expect(result.statusId).toBe(WorkItemStatus.QUEUED);
      expect(result.statusName).toBe("Queued");
      expect(result.priority).toBe(5);
      expect(result.data).toEqual({ workflow: "test", step: 1 });
      expect(result.assignedBy).toBe(TEST_UUIDS.USER_1);
      expect(result.displayId).toBeDefined();
      expect(result.displayId).toBeGreaterThan(0);
      expect(result.locked).toBe(false);
      expect(result.tags).toEqual([]);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
    });

    it("should create items with incremental display IDs", async () => {
      const baseInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const item1 = await repository.create(baseInput);
      const item2 = await repository.create(baseInput);
      const item3 = await repository.create(baseInput);

      expect(item1.displayId).toBeDefined();
      expect(item2.displayId).toBe(item1.displayId! + 1);
      expect(item3.displayId).toBe(item2.displayId! + 1);
    });

    it("should create items with different display ID sequences per project", async () => {
      const project1Input = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const project2Input = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_2,
        statusId: WorkItemStatus.QUEUED,
      };

      const p1Item1 = await repository.create(project1Input);
      const p2Item1 = await repository.create(project2Input);
      const p1Item2 = await repository.create(project1Input);

      expect(p1Item1.displayId).toBe(1);
      expect(p2Item1.displayId).toBe(1); // Separate counter
      expect(p1Item2.displayId).toBe(2);
    });

    it("should handle concurrent item creation with atomic display ID allocation", async () => {
      const baseInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      // Create multiple items concurrently
      const promises = Array.from({ length: 5 }, () => repository.create(baseInput));
      const items = await Promise.all(promises);

      // All items should have unique display IDs
      const displayIds = items.map(item => item.displayId).sort((a, b) => a! - b!);
      const expectedIds = [1, 2, 3, 4, 5];
      expect(displayIds).toEqual(expectedIds);

      // All items should have unique IDs
      const itemIds = items.map(item => item.id);
      expect(new Set(itemIds).size).toBe(5);
    });
  });

  describe("findById", () => {
    it("should find an existing item by ID", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
        data: { test: "data" },
      };

      const createdItem = await repository.create(createInput);
      const foundItem = await repository.findById(createdItem.id, TEST_UUIDS.TENANT_1);

      expect(foundItem).not.toBeNull();
      expect(foundItem!.id).toBe(createdItem.id);
      expect(foundItem!.tenantId).toBe(TEST_UUIDS.TENANT_1);
      expect(foundItem!.data).toEqual({ test: "data" });
    });

    it("should return null for non-existent item", async () => {
      const result = await repository.findById("non-existent-id", TEST_UUIDS.TENANT_1);
      expect(result).toBeNull();
    });

    it("should return null for soft-deleted item", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      await repository.delete(createdItem.id, TEST_UUIDS.TENANT_1);

      const result = await repository.findById(createdItem.id, TEST_UUIDS.TENANT_1);
      expect(result).toBeNull();
    });

    it("should respect tenant isolation", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      // Try to find with different tenant ID
      const result = await repository.findById(createdItem.id, TEST_UUIDS.TENANT_2);
      expect(result).toBeNull();
    });
  });

  describe("findByDisplayId", () => {
    it("should find item by project and display ID", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      const foundItem = await repository.findByDisplayId(
        TEST_UUIDS.PROJECT_1,
        createdItem.displayId!,
        TEST_UUIDS.TENANT_1
      );

      expect(foundItem).not.toBeNull();
      expect(foundItem!.id).toBe(createdItem.id);
      expect(foundItem!.displayId).toBe(createdItem.displayId);
    });

    it("should return null for non-existent display ID", async () => {
      const result = await repository.findByDisplayId(
        TEST_UUIDS.PROJECT_1,
        999,
        TEST_UUIDS.TENANT_1
      );
      expect(result).toBeNull();
    });

    it("should handle project isolation for display IDs", async () => {
      const project1Input = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(project1Input);
      
      // Try to find with different project ID but same display ID
      const result = await repository.findByDisplayId(
        TEST_UUIDS.PROJECT_2,
        createdItem.displayId!,
        TEST_UUIDS.TENANT_1
      );
      expect(result).toBeNull();
    });
  });

  describe("findByAutomationId", () => {
    it("should find item by automation ID", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        automationId: TEST_AUTOMATION_IDS.AUTOMATION_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      const foundItem = await repository.findByAutomationId(
        TEST_AUTOMATION_IDS.AUTOMATION_1,
        TEST_UUIDS.TENANT_1
      );

      expect(foundItem).not.toBeNull();
      expect(foundItem!.id).toBe(createdItem.id);
      expect(foundItem!.automationId).toBe(TEST_AUTOMATION_IDS.AUTOMATION_1);
    });

    it("should return null for non-existent automation ID", async () => {
      const result = await repository.findByAutomationId(
        "non-existent-automation",
        TEST_UUIDS.TENANT_1
      );
      expect(result).toBeNull();
    });

    it("should respect tenant isolation for automation IDs", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        automationId: TEST_AUTOMATION_IDS.AUTOMATION_1,
        statusId: WorkItemStatus.QUEUED,
      };

      await repository.create(createInput);
      
      // Try to find with different tenant ID
      const result = await repository.findByAutomationId(
        TEST_AUTOMATION_IDS.AUTOMATION_1,
        TEST_UUIDS.TENANT_2
      );
      expect(result).toBeNull();
    });
  });

  describe("update", () => {
    it("should update item fields successfully", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
        priority: 1,
        data: { original: "value" },
      };

      const createdItem = await repository.create(createInput);
      
      const updateInput = {
        statusId: WorkItemStatus.IN_PROGRESS,
        priority: 5,
        data: { updated: "value" },
        assignedTo: TEST_UUIDS.USER_1,
      };

      const updatedItem = await repository.update(
        createdItem.id,
        updateInput,
        TEST_UUIDS.TENANT_1
      );

      expect(updatedItem.statusId).toBe(WorkItemStatus.IN_PROGRESS);
      expect(updatedItem.statusName).toBe("In Progress");
      expect(updatedItem.priority).toBe(5);
      expect(updatedItem.data).toEqual({ updated: "value" });
      expect(updatedItem.assignedTo).toBe(TEST_UUIDS.USER_1);
      expect(updatedItem.updatedAt.getTime()).toBeGreaterThan(createdItem.updatedAt.getTime());
    });

    it("should handle partial updates", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
        priority: 1,
      };

      const createdItem = await repository.create(createInput);
      
      const updateInput = {
        priority: 10,
      };

      const updatedItem = await repository.update(
        createdItem.id,
        updateInput,
        TEST_UUIDS.TENANT_1
      );

      expect(updatedItem.priority).toBe(10);
      expect(updatedItem.statusId).toBe(WorkItemStatus.QUEUED); // Unchanged
      expect(updatedItem.tenantId).toBe(TEST_UUIDS.TENANT_1); // Unchanged
    });

    it("should throw error for non-existent item", async () => {
      await expect(
        repository.update("non-existent-id", { priority: 5 }, TEST_UUIDS.TENANT_1)
      ).rejects.toThrow("Item with ID non-existent-id not found");
    });

    it("should handle concurrent updates with optimistic concurrency", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
        priority: 1,
      };

      const createdItem = await repository.create(createInput);

      // Start two concurrent updates
      const update1Promise = repository.update(
        createdItem.id,
        { priority: 5 },
        TEST_UUIDS.TENANT_1
      );

      const update2Promise = repository.update(
        createdItem.id,
        { priority: 10 },
        TEST_UUIDS.TENANT_1
      );

      // One should succeed, one should fail with concurrency error
      const results = await Promise.allSettled([update1Promise, update2Promise]);
      
      const succeeded = results.filter(r => r.status === "fulfilled");
      const failed = results.filter(r => r.status === "rejected");

      expect(succeeded.length).toBe(1);
      expect(failed.length).toBe(1);
      
      if (failed[0].status === "rejected") {
        expect(failed[0].reason.message).toContain("was modified by another user");
      }
    });
  });

  describe("delete", () => {
    it("should soft delete an item", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      await repository.delete(createdItem.id, TEST_UUIDS.TENANT_1);

      // Item should not be found after deletion
      const result = await repository.findById(createdItem.id, TEST_UUIDS.TENANT_1);
      expect(result).toBeNull();

      // But should exist in database with deletedAt set
      const cosmosItem = await cosmosTestHelper.getItemById(
        createdItem.id,
        TEST_UUIDS.TENANT_1,
        TEST_UUIDS.PROJECT_1
      );
      expect(cosmosItem.deletedAt).toBeDefined();
    });

    it("should throw error for non-existent item", async () => {
      await expect(
        repository.delete("non-existent-id", TEST_UUIDS.TENANT_1)
      ).rejects.toThrow("Item with ID non-existent-id not found");
    });

    it("should handle concurrent deletion with optimistic concurrency", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);

      // Start two concurrent deletions
      const delete1Promise = repository.delete(createdItem.id, TEST_UUIDS.TENANT_1);
      const delete2Promise = repository.delete(createdItem.id, TEST_UUIDS.TENANT_1);

      // One should succeed, one should fail
      const results = await Promise.allSettled([delete1Promise, delete2Promise]);
      
      const succeeded = results.filter(r => r.status === "fulfilled");
      const failed = results.filter(r => r.status === "rejected");

      expect(succeeded.length).toBe(1);
      expect(failed.length).toBe(1);
    });
  });

  describe("assignItem", () => {
    it("should assign item to user", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      const assignedItem = await repository.assignItem(
        createdItem.id,
        TEST_UUIDS.USER_1,
        TEST_UUIDS.USER_2,
        TEST_UUIDS.TENANT_1
      );

      expect(assignedItem.assignedTo).toBe(TEST_UUIDS.USER_1);
      expect(assignedItem.assignedBy).toBe(TEST_UUIDS.USER_2);
      expect(assignedItem.updatedAt.getTime()).toBeGreaterThan(createdItem.updatedAt.getTime());
    });

    it("should throw error for non-existent item", async () => {
      await expect(
        repository.assignItem(
          "non-existent-id",
          TEST_UUIDS.USER_1,
          TEST_UUIDS.USER_2,
          TEST_UUIDS.TENANT_1
        )
      ).rejects.toThrow("Item with ID non-existent-id not found");
    });
  });

  describe("lockItem and unlockItem", () => {
    it("should lock an item", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      const lockedItem = await repository.lockItem(
        createdItem.id,
        TEST_UUIDS.USER_1,
        TEST_UUIDS.TENANT_1
      );

      expect(lockedItem.locked).toBe(true);
      expect(lockedItem.lockedBy).toBe(TEST_UUIDS.USER_1);
      expect(lockedItem.updatedAt.getTime()).toBeGreaterThan(createdItem.updatedAt.getTime());
    });

    it("should unlock an item", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      // Lock first
      const lockedItem = await repository.lockItem(
        createdItem.id,
        TEST_UUIDS.USER_1,
        TEST_UUIDS.TENANT_1
      );

      // Then unlock
      const unlockedItem = await repository.unlockItem(
        createdItem.id,
        TEST_UUIDS.TENANT_1
      );

      expect(unlockedItem.locked).toBe(false);
      expect(unlockedItem.lockedBy).toBe("");
      expect(unlockedItem.updatedAt.getTime()).toBeGreaterThan(lockedItem.updatedAt.getTime());
    });
  });

  describe("findAll with filters", () => {
    beforeEach(async () => {
      // Create test data
      const baseInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
      };

      await repository.create({
        ...baseInput,
        statusId: WorkItemStatus.QUEUED,
        priority: 1,
        assignedTo: TEST_UUIDS.USER_1,
      });

      await repository.create({
        ...baseInput,
        statusId: WorkItemStatus.IN_PROGRESS,
        priority: 5,
        assignedTo: TEST_UUIDS.USER_2,
      });

      await repository.create({
        ...baseInput,
        projectId: TEST_UUIDS.PROJECT_2,
        statusId: WorkItemStatus.QUEUED,
        priority: 10,
      });
    });

    it("should return all items without filters", async () => {
      const result = await repository.findAll();

      expect(result.items).toHaveLength(3);
      expect(result.total).toBe(3);
      expect(result.hasMore).toBe(false);
    });

    it("should filter by tenant ID", async () => {
      const result = await repository.findAll({
        tenantId: TEST_UUIDS.TENANT_1,
      });

      expect(result.items).toHaveLength(3);
      expect(result.items.every(item => item.tenantId === TEST_UUIDS.TENANT_1)).toBe(true);
    });

    it("should filter by project ID", async () => {
      const result = await repository.findAll({
        projectId: TEST_UUIDS.PROJECT_1,
      });

      expect(result.items).toHaveLength(2);
      expect(result.items.every(item => item.projectId === TEST_UUIDS.PROJECT_1)).toBe(true);
    });

    it("should filter by status ID", async () => {
      const result = await repository.findAll({
        statusId: WorkItemStatus.QUEUED,
      });

      expect(result.items).toHaveLength(2);
      expect(result.items.every(item => item.statusId === WorkItemStatus.QUEUED)).toBe(true);
    });

    it("should filter by assigned user", async () => {
      const result = await repository.findAll({
        assignedTo: TEST_UUIDS.USER_1,
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].assignedTo).toBe(TEST_UUIDS.USER_1);
    });

    it("should filter by lock status", async () => {
      // Lock one item
      const allItems = await repository.findAll();
      await repository.lockItem(allItems.items[0].id, TEST_UUIDS.USER_1, TEST_UUIDS.TENANT_1);

      const lockedResult = await repository.findAll({ locked: true });
      const unlockedResult = await repository.findAll({ locked: false });

      expect(lockedResult.items).toHaveLength(1);
      expect(lockedResult.items[0].locked).toBe(true);
      expect(unlockedResult.items).toHaveLength(2);
      expect(unlockedResult.items.every(item => !item.locked)).toBe(true);
    });

    it("should handle pagination", async () => {
      const page1 = await repository.findAll({ page: 1, limit: 2 });
      const page2 = await repository.findAll({ page: 2, limit: 2 });

      expect(page1.items).toHaveLength(2);
      expect(page1.total).toBe(3);
      expect(page1.hasMore).toBe(true);
      expect(page1.page).toBe(1);
      expect(page1.limit).toBe(2);

      expect(page2.items).toHaveLength(1);
      expect(page2.total).toBe(3);
      expect(page2.hasMore).toBe(false);
      expect(page2.page).toBe(2);
      expect(page2.limit).toBe(2);
    });

    it("should combine multiple filters", async () => {
      const result = await repository.findAll({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
        locked: false,
      });

      expect(result.items).toHaveLength(1);
      const item = result.items[0];
      expect(item.tenantId).toBe(TEST_UUIDS.TENANT_1);
      expect(item.projectId).toBe(TEST_UUIDS.PROJECT_1);
      expect(item.statusId).toBe(WorkItemStatus.QUEUED);
      expect(item.locked).toBe(false);
    });
  });

  describe("findByProjectId", () => {
    it("should find items by project ID", async () => {
      const project1Input = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const project2Input = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_2,
        statusId: WorkItemStatus.QUEUED,
      };

      await repository.create(project1Input);
      await repository.create(project1Input);
      await repository.create(project2Input);

      const result = await repository.findByProjectId(TEST_UUIDS.PROJECT_1);

      expect(result.items).toHaveLength(2);
      expect(result.items.every(item => item.projectId === TEST_UUIDS.PROJECT_1)).toBe(true);
    });

    it("should support additional filters for project items", async () => {
      const baseInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
      };

      await repository.create({
        ...baseInput,
        statusId: WorkItemStatus.QUEUED,
        assignedTo: TEST_UUIDS.USER_1,
      });

      await repository.create({
        ...baseInput,
        statusId: WorkItemStatus.IN_PROGRESS,
        assignedTo: TEST_UUIDS.USER_1,
      });

      const result = await repository.findByProjectId(TEST_UUIDS.PROJECT_1, {
        statusId: WorkItemStatus.QUEUED,
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].statusId).toBe(WorkItemStatus.QUEUED);
    });
  });

  describe("atomicLockItem", () => {
    it("should atomically lock and update item status", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      const lockedItem = await repository.atomicLockItem(
        createdItem.id,
        TEST_UUIDS.TENANT_1,
        TEST_UUIDS.USER_1
      );

      expect(lockedItem).not.toBeNull();
      expect(lockedItem!.locked).toBe(true);
      expect(lockedItem!.lockedBy).toBe(TEST_UUIDS.USER_1);
      expect(lockedItem!.statusId).toBe(2); // IN_PROGRESS
      expect(lockedItem!.statusName).toBe("IN_PROGRESS");
      expect(lockedItem!.lastUpdatedBy).toBe(TEST_UUIDS.USER_1);
    });

    it("should fail to lock an already locked item", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);
      
      // Lock first time
      await repository.atomicLockItem(createdItem.id, TEST_UUIDS.TENANT_1, TEST_UUIDS.USER_1);

      // Try to lock again
      await expect(
        repository.atomicLockItem(createdItem.id, TEST_UUIDS.TENANT_1, TEST_UUIDS.USER_2)
      ).rejects.toThrow("Item was modified by another process");
    });

    it("should return null for non-existent item", async () => {
      const result = await repository.atomicLockItem(
        "non-existent-id",
        TEST_UUIDS.TENANT_1,
        TEST_UUIDS.USER_1
      );

      expect(result).toBeNull();
    });

    it("should handle concurrent atomic lock attempts", async () => {
      const createInput = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      };

      const createdItem = await repository.create(createInput);

      // Start two concurrent lock attempts
      const lock1Promise = repository.atomicLockItem(
        createdItem.id,
        TEST_UUIDS.TENANT_1,
        TEST_UUIDS.USER_1
      );

      const lock2Promise = repository.atomicLockItem(
        createdItem.id,
        TEST_UUIDS.TENANT_1,
        TEST_UUIDS.USER_2
      );

      // One should succeed, one should fail
      const results = await Promise.allSettled([lock1Promise, lock2Promise]);
      
      const succeeded = results.filter(r => r.status === "fulfilled");
      const failed = results.filter(r => r.status === "rejected");

      expect(succeeded.length).toBe(1);
      expect(failed.length).toBe(1);
      
      if (failed[0].status === "rejected") {
        expect(failed[0].reason.message).toContain("modified by another process");
      }
    });
  });

  describe("getCapabilities", () => {
    it("should return correct capabilities", () => {
      const capabilities = repository.getCapabilities();

      expect(capabilities).toHaveProperty("supportsAdvancedTagFiltering");
      expect(capabilities).toHaveProperty("supportsArrayContains");
      expect(capabilities).toHaveProperty("supportsSubqueries");
      expect(capabilities).toHaveProperty("supportsHierarchicalPartitionKeys");
      expect(capabilities.supportsHierarchicalPartitionKeys).toBe(true);
    });
  });
});