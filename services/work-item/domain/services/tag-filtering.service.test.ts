import { describe, it, expect } from "vitest";
import { TagFilteringService } from "./tag-filtering.service";
import {
  createTestItem,
  createTestEmbeddedTag,
} from "../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { ItemStatus } from "@/db/client/enums";

describe("TagFilteringService", () => {
  describe("filterItemsByTags", () => {
    it("should return all items when no tag filters are provided", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "bug" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      expect(result).toEqual(items);
    });

    it("should filter items that include all specified tags", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "bug" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "feature" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["urgent", "bug"],
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(items[0].id); // Should be the first item that has both tags
    });

    it("should exclude items that have any specified excluded tags", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "bug" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "feature" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsExclude: ["bug"],
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      expect(result.map((item) => item.id)).toEqual(
        expect.arrayContaining([
          items[0].id, // urgent item
          items[2].id, // feature item (not the bug item)
        ]),
      );
    });

    it("should handle both include and exclude filters together", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "backend" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "frontend" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "blocked" }),
          ],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["urgent"], // Must have urgent
        tagsExclude: ["blocked"], // But not blocked
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      // Check that we got the expected items based on their tags
      const resultTags = result.map(
        (item) => item.tags?.map((t) => t.value) || [],
      );
      expect(resultTags).toEqual(
        expect.arrayContaining([
          ["urgent", "backend"],
          ["urgent", "frontend"],
        ]),
      );
    });

    it("should handle items with no tags", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: undefined,
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["urgent"],
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(0);
    });

    it("should handle wildcard patterns in include filters", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "client-alpha" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "client-beta" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "server-gamma" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["client*"], // Wildcard pattern
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      // Check that we got items with client-* tags
      const resultTags = result.map(
        (item) => item.tags?.map((t) => t.value) || [],
      );
      expect(resultTags).toEqual(
        expect.arrayContaining([["client-alpha"], ["client-beta"]]),
      );
    });

    it("should handle wildcard patterns in exclude filters", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "automation-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "manual-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "pending" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsExclude: ["*ready"], // Exclude anything ending with "ready"
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(1);
      // Check that we got the item with "pending" tag (not ending with "ready")
      expect(result[0].tags?.some((t) => t.value === "pending")).toBe(true);
    });

    it("should handle case insensitive tag matching", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "URGENT" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "Bug" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["urgent"], // lowercase filter
        tagsExclude: ["BUG"], // uppercase filter
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(1);
      // Check that we got the item with "URGENT" tag (case insensitive match)
      expect(result[0].tags?.some((t) => t.value === "URGENT")).toBe(true);
    });

    it("should return empty array when no items match filters", () => {
      const items = [
        createTestItem({
          tags: [createTestEmbeddedTag({ value: "feature" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["urgent", "critical"], // Item doesn't have both
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(0);
    });

    it("should handle multiple items with complex tag combinations", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "backend" }),
            createTestEmbeddedTag({ value: "api" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "frontend" }),
            createTestEmbeddedTag({ value: "blocked" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [
            createTestEmbeddedTag({ value: "normal" }),
            createTestEmbeddedTag({ value: "backend" }),
            createTestEmbeddedTag({ value: "api" }),
          ],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["backend", "api"], // Must have both backend and api
        tagsExclude: ["blocked"], // But not blocked
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      // Check that we got items that have both "backend" and "api" tags but not "blocked"
      result.forEach((item) => {
        const tagValues = item.tags?.map((t) => t.value) || [];
        expect(tagValues).toContain("backend");
        expect(tagValues).toContain("api");
        expect(tagValues).not.toContain("blocked");
      });
    });
  });

  describe("doesTagMatch private method testing via filterItemsByTags", () => {
    it("should handle contains wildcard pattern (*value*)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "pre-automation-post" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "automation" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "manual" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["*automation*"], // Contains pattern
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      // Check that we got items containing "automation" in their tag values
      const resultTags = result.map(
        (item) => item.tags?.map((t) => t.value) || [],
      );
      expect(resultTags).toEqual(
        expect.arrayContaining([["pre-automation-post"], ["automation"]]),
      );
    });

    it("should handle starts with wildcard pattern (value*)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "client-alpha" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "client-beta" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "server-gamma" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["client*"], // Starts with pattern
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      // Check that we got items starting with "client" in their tag values
      const resultTags = result.map(
        (item) => item.tags?.map((t) => t.value) || [],
      );
      expect(resultTags).toEqual(
        expect.arrayContaining([["client-alpha"], ["client-beta"]]),
      );
    });

    it("should handle ends with wildcard pattern (*value)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "automation-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "manual-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "pending" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["*ready"], // Ends with pattern
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(2);
      // Check that we got items ending with "ready" in their tag values
      const resultTags = result.map(
        (item) => item.tags?.map((t) => t.value) || [],
      );
      expect(resultTags).toEqual(
        expect.arrayContaining([["automation-ready"], ["manual-ready"]]),
      );
    });

    it("should handle exact match pattern (no wildcards)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "urgent-special" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "super-urgent" })],
        }),
      ];

      const filters = {
        organizationId: TEST_UUIDS.ORGANIZATION_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statuses: [ItemStatus.QUEUED, ItemStatus.IN_PROGRESS],
        tagsInclude: ["urgent"], // Exact match only
      };

      const result = TagFilteringService.filterItemsByTags(items, filters);

      expect(result).toHaveLength(1);
      // Check that we got the item with exactly "urgent" tag (no partial matches)
      expect(result[0].tags?.some((t) => t.value === "urgent")).toBe(true);
    });
  });
});
