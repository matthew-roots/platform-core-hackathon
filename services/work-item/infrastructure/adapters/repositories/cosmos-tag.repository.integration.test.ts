import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { CosmosTagRepository } from "./cosmos-tag.repository";
import { CosmosItemRepository } from "./cosmos-item.repository";
import { cosmosTestHelper } from "../../../tests/utils/cosmos-test-helpers";
import { createTestEmbeddedTag } from "../../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "../../../../../../tests/utils/uuid-helpers";
import { WorkItemStatus } from "../../../../../../types/work-item-status";

describe("CosmosTagRepository Integration Tests", () => {
  let tagRepository: CosmosTagRepository;
  let itemRepository: CosmosItemRepository; // To create test items
  let testItemId: string;

  beforeAll(async () => {
    await cosmosTestHelper.setup();
    const client = cosmosTestHelper.getClient();
    tagRepository = new CosmosTagRepository(client, "test-work-items");
    itemRepository = new CosmosItemRepository(client, "test-work-items");
  });

  afterAll(async () => {
    await cosmosTestHelper.cleanup();
  });

  beforeEach(async () => {
    await cosmosTestHelper.cleanup();
    
    // Create a test item for tag operations
    const createInput = {
      tenantId: TEST_UUIDS.TENANT_1,
      projectId: TEST_UUIDS.PROJECT_1,
      statusId: WorkItemStatus.QUEUED,
      data: { test: "data" },
    };
    const createdItem = await itemRepository.create(createInput);
    testItemId = createdItem.id;
  });

  describe("addTagToItem", () => {
    it("should add a new tag to an item", async () => {
      const tagName = "urgent";

      const result = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        tagName
      );

      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("urgent");
      expect(result[0].id).toBeDefined();
      expect(result[0].createdAt).toBeInstanceOf(Date);
      expect(result[0].updatedAt).toBeInstanceOf(Date);
    });

    it("should add multiple tags to an item", async () => {
      await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "urgent"
      );

      const result = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "bug"
      );

      expect(result).toHaveLength(2);
      expect(result.map(tag => tag.value)).toEqual(expect.arrayContaining(["urgent", "bug"]));
    });

    it("should not add duplicate tags (case insensitive)", async () => {
      await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "urgent"
      );

      const result = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "URGENT"
      );

      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("urgent");
    });

    it("should normalize tag names", async () => {
      const result = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "  HIGH Priority  "
      );

      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("high priority");
    });

    it("should validate tag names and reject invalid ones", async () => {
      const invalidTagNames = ["", "   ", "a".repeat(51), "tag@invalid"];

      for (const tagName of invalidTagNames) {
        await expect(
          tagRepository.addTagToItem(
            testItemId as any,
            TEST_UUIDS.TENANT_1,
            tagName
          )
        ).rejects.toThrow();
      }
    });

    it("should throw error for non-existent item", async () => {
      await expect(
        tagRepository.addTagToItem(
          "non-existent-id" as any,
          TEST_UUIDS.TENANT_1,
          "urgent"
        )
      ).rejects.toThrow("Item with ID non-existent-id not found");
    });

    it("should respect tenant isolation", async () => {
      await expect(
        tagRepository.addTagToItem(
          testItemId as any,
          TEST_UUIDS.TENANT_2,
          "urgent"
        )
      ).rejects.toThrow("Item with ID");
    });

    it("should handle adding tags to items with existing tags", async () => {
      // Add first tag
      await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "urgent"
      );

      // Add second tag
      const result = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "feature"
      );

      expect(result).toHaveLength(2);
      expect(result.map(tag => tag.value)).toEqual(expect.arrayContaining(["urgent", "feature"]));
    });

    it("should maintain tag creation and update timestamps", async () => {
      const before = new Date();
      
      const result = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        "urgent"
      );

      const after = new Date();

      expect(result[0].createdAt).toBeInstanceOf(Date);
      expect(result[0].updatedAt).toBeInstanceOf(Date);
      expect(result[0].createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(result[0].createdAt.getTime()).toBeLessThanOrEqual(after.getTime());
      expect(result[0].createdAt.getTime()).toEqual(result[0].updatedAt.getTime());
    });
  });

  describe("removeTagsFromItem", () => {
    beforeEach(async () => {
      // Add some tags to work with
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "urgent");
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "bug");
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "feature");
    });

    it("should remove tags by ID", async () => {
      const currentTags = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );
      
      const tagToRemove = currentTags.find(tag => tag.value === "bug");
      expect(tagToRemove).toBeDefined();

      const result = await tagRepository.removeTagsFromItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        [tagToRemove!.id]
      );

      expect(result).toHaveLength(2);
      expect(result.map(tag => tag.value)).not.toContain("bug");
      expect(result.map(tag => tag.value)).toEqual(expect.arrayContaining(["urgent", "feature"]));
    });

    it("should remove multiple tags by ID", async () => {
      const currentTags = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );
      
      const tagsToRemove = currentTags
        .filter(tag => ["bug", "urgent"].includes(tag.value))
        .map(tag => tag.id);

      const result = await tagRepository.removeTagsFromItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        tagsToRemove
      );

      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("feature");
    });

    it("should handle removing non-existent tag IDs", async () => {
      const result = await tagRepository.removeTagsFromItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        ["non-existent-tag-id"]
      );

      // Should still have all 3 original tags
      expect(result).toHaveLength(3);
      expect(result.map(tag => tag.value)).toEqual(
        expect.arrayContaining(["urgent", "bug", "feature"])
      );
    });

    it("should handle empty tag ID list", async () => {
      const result = await tagRepository.removeTagsFromItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        []
      );

      // Should still have all 3 original tags
      expect(result).toHaveLength(3);
      expect(result.map(tag => tag.value)).toEqual(
        expect.arrayContaining(["urgent", "bug", "feature"])
      );
    });

    it("should remove all tags when all IDs are provided", async () => {
      const currentTags = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );
      
      const allTagIds = currentTags.map(tag => tag.id);

      const result = await tagRepository.removeTagsFromItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        allTagIds
      );

      expect(result).toHaveLength(0);
    });

    it("should throw error for non-existent item", async () => {
      await expect(
        tagRepository.removeTagsFromItem(
          "non-existent-id" as any,
          TEST_UUIDS.TENANT_1,
          ["tag-id"]
        )
      ).rejects.toThrow("Item with ID non-existent-id not found");
    });
  });

  describe("getTagsForItem", () => {
    it("should return empty array for item with no tags", async () => {
      const result = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toEqual([]);
    });

    it("should return all tags for an item", async () => {
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "urgent");
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "bug");

      const result = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toHaveLength(2);
      expect(result.map(tag => tag.value)).toEqual(expect.arrayContaining(["urgent", "bug"]));
      expect(result[0]).toHaveProperty("id");
      expect(result[0]).toHaveProperty("createdAt");
      expect(result[0]).toHaveProperty("updatedAt");
    });

    it("should return tags with proper date objects", async () => {
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "urgent");

      const result = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );

      expect(result[0].createdAt).toBeInstanceOf(Date);
      expect(result[0].updatedAt).toBeInstanceOf(Date);
    });

    it("should throw error for non-existent item", async () => {
      await expect(
        tagRepository.getTagsForItem(
          "non-existent-id" as any,
          TEST_UUIDS.TENANT_1
        )
      ).rejects.toThrow("Item with ID non-existent-id not found");
    });

    it("should respect tenant isolation", async () => {
      await tagRepository.addTagToItem(testItemId as any, TEST_UUIDS.TENANT_1, "urgent");

      await expect(
        tagRepository.getTagsForItem(
          testItemId as any,
          TEST_UUIDS.TENANT_2
        )
      ).rejects.toThrow("Item with ID");
    });
  });

  describe("getProjectTags", () => {
    beforeEach(async () => {
      // Create multiple items with various tags
      const item1 = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      });

      const item2 = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      });

      const item3 = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_2, // Different project
        statusId: WorkItemStatus.QUEUED,
      });

      // Add tags to items
      await tagRepository.addTagToItem(item1.id as any, TEST_UUIDS.TENANT_1, "urgent");
      await tagRepository.addTagToItem(item1.id as any, TEST_UUIDS.TENANT_1, "bug");
      
      await tagRepository.addTagToItem(item2.id as any, TEST_UUIDS.TENANT_1, "urgent");
      await tagRepository.addTagToItem(item2.id as any, TEST_UUIDS.TENANT_1, "feature");
      
      await tagRepository.addTagToItem(item3.id as any, TEST_UUIDS.TENANT_1, "documentation");
    });

    it("should aggregate tags for a project", async () => {
      const result = await tagRepository.getProjectTags(
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toHaveLength(3);
      
      const urgentTag = result.find(tag => tag.tag === "urgent");
      expect(urgentTag).toBeDefined();
      expect(urgentTag!.count).toBe(2);
      expect(urgentTag!.lastUsed).toBeInstanceOf(Date);

      const bugTag = result.find(tag => tag.tag === "bug");
      expect(bugTag).toBeDefined();
      expect(bugTag!.count).toBe(1);

      const featureTag = result.find(tag => tag.tag === "feature");
      expect(featureTag).toBeDefined();
      expect(featureTag!.count).toBe(1);

      // Should not include tags from different project
      const docTag = result.find(tag => tag.tag === "documentation");
      expect(docTag).toBeUndefined();
    });

    it("should sort tags by usage count descending", async () => {
      const result = await tagRepository.getProjectTags(
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      // "urgent" appears twice, others appear once
      expect(result[0].tag).toBe("urgent");
      expect(result[0].count).toBe(2);
      
      // Other tags should have count of 1
      expect(result[1].count).toBe(1);
      expect(result[2].count).toBe(1);
    });

    it("should return empty array for project with no tagged items", async () => {
      const emptyProjectId = TEST_UUIDS.generateTestId("project", 99);
      
      const result = await tagRepository.getProjectTags(
        emptyProjectId,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toEqual([]);
    });

    it("should respect tenant isolation", async () => {
      const result = await tagRepository.getProjectTags(
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_2 // Different tenant
      );

      expect(result).toEqual([]);
    });

    it("should handle project with items that have no tags", async () => {
      const emptyProject = TEST_UUIDS.generateTestId("project", 88);
      
      // Create item with no tags
      await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: emptyProject,
        statusId: WorkItemStatus.QUEUED,
      });

      const result = await tagRepository.getProjectTags(
        emptyProject,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toEqual([]);
    });

    it("should track latest usage date for duplicate tags", async () => {
      // Create item and add a tag
      const item = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      });

      const before = new Date();
      await tagRepository.addTagToItem(item.id as any, TEST_UUIDS.TENANT_1, "test-tag");
      
      // Small delay to ensure different timestamp
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const after = new Date();
      
      const result = await tagRepository.getProjectTags(
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      const testTag = result.find(tag => tag.tag === "test-tag");
      expect(testTag).toBeDefined();
      expect(testTag!.lastUsed.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(testTag!.lastUsed.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe("findItemsByTag", () => {
    let item1Id: string;
    let item2Id: string;
    let item3Id: string;

    beforeEach(async () => {
      // Create test items
      const item1 = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      });

      const item2 = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusId: WorkItemStatus.QUEUED,
      });

      const item3 = await itemRepository.create({
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_2, // Different project
        statusId: WorkItemStatus.QUEUED,
      });

      item1Id = item1.id;
      item2Id = item2.id;
      item3Id = item3.id;

      // Add tags to items
      await tagRepository.addTagToItem(item1Id as any, TEST_UUIDS.TENANT_1, "urgent");
      await tagRepository.addTagToItem(item1Id as any, TEST_UUIDS.TENANT_1, "bug");
      
      await tagRepository.addTagToItem(item2Id as any, TEST_UUIDS.TENANT_1, "urgent");
      await tagRepository.addTagToItem(item2Id as any, TEST_UUIDS.TENANT_1, "feature");
      
      await tagRepository.addTagToItem(item3Id as any, TEST_UUIDS.TENANT_1, "urgent");
    });

    it("should find all items with a specific tag in a project", async () => {
      const result = await tagRepository.findItemsByTag(
        "urgent",
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toHaveLength(2);
      expect(result).toEqual(expect.arrayContaining([item1Id, item2Id]));
      expect(result).not.toContain(item3Id); // Different project
    });

    it("should find items with unique tag", async () => {
      const result = await tagRepository.findItemsByTag(
        "bug",
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(item1Id);
    });

    it("should return empty array for non-existent tag", async () => {
      const result = await tagRepository.findItemsByTag(
        "non-existent-tag",
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toEqual([]);
    });

    it("should respect project isolation", async () => {
      const result = await tagRepository.findItemsByTag(
        "urgent",
        TEST_UUIDS.PROJECT_2,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(item3Id);
    });

    it("should respect tenant isolation", async () => {
      const result = await tagRepository.findItemsByTag(
        "urgent",
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_2 // Different tenant
      );

      expect(result).toEqual([]);
    });

    it("should handle case-sensitive tag matching", async () => {
      const result = await tagRepository.findItemsByTag(
        "URGENT", // Different case
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      // Should not find items (tags are stored lowercase)
      expect(result).toEqual([]);
    });

    it("should exclude deleted items", async () => {
      // Delete one of the items with "urgent" tag
      await itemRepository.delete(item1Id, TEST_UUIDS.TENANT_1);

      const result = await tagRepository.findItemsByTag(
        "urgent",
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(item2Id);
    });

    it("should return distinct item IDs", async () => {
      // This test ensures that if an item has the same tag multiple times,
      // it only appears once in the results
      const result = await tagRepository.findItemsByTag(
        "urgent",
        TEST_UUIDS.PROJECT_1,
        TEST_UUIDS.TENANT_1
      );

      const uniqueIds = [...new Set(result)];
      expect(result.length).toBe(uniqueIds.length);
    });
  });

  describe("getCapabilities", () => {
    it("should return correct capabilities", () => {
      const capabilities = tagRepository.getCapabilities();

      expect(capabilities).toHaveProperty("supportsAdvancedTagFiltering");
      expect(capabilities).toHaveProperty("supportsArrayContains");
      expect(capabilities).toHaveProperty("supportsSubqueries");
      expect(capabilities).toHaveProperty("supportsHierarchicalPartitionKeys");
      expect(capabilities.supportsHierarchicalPartitionKeys).toBe(true);
    });
  });

  describe("tag format conversion", () => {
    it("should properly convert between domain and cosmos formats", async () => {
      const tagName = "test-conversion";
      
      // Add tag
      const addedTags = await tagRepository.addTagToItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1,
        tagName
      );

      // Get tags back
      const retrievedTags = await tagRepository.getTagsForItem(
        testItemId as any,
        TEST_UUIDS.TENANT_1
      );

      // Verify format consistency
      expect(retrievedTags).toHaveLength(1);
      expect(retrievedTags[0].value).toBe(addedTags[0].value);
      expect(retrievedTags[0].id).toBe(addedTags[0].id);
      expect(retrievedTags[0].createdAt).toEqual(addedTags[0].createdAt);
      expect(retrievedTags[0].updatedAt).toEqual(addedTags[0].updatedAt);
      
      // Ensure dates are Date objects, not strings
      expect(retrievedTags[0].createdAt).toBeInstanceOf(Date);
      expect(retrievedTags[0].updatedAt).toBeInstanceOf(Date);
    });
  });
});