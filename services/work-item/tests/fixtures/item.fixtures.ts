import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import {
  Item,
  EmbeddedTag,
  CreateItemInput,
  UpdateItemInput,
} from "@/work-item/domain/entities/item.entity";
import { Status } from "@/work-item/domain/entities/status.entity";
import { Tag } from "@/work-item/domain/entities/tag.entity";
import { Document } from "@/work-item/domain/entities/document.entity";
import { IsUUID } from "@/types/validations";

export const TEST_ITEM_IDS = {
  ITEM_1: TEST_UUIDS.generateTestId("item", 1) as string & IsUUID,
  ITEM_2: TEST_UUIDS.generateTestId("item", 2) as string & IsUUID,
  ITEM_3: TEST_UUIDS.generateTestId("item", 3) as string & IsUUID,
  ITEM_LOCKED: TEST_UUIDS.generateTestId("item", 4) as string & IsUUID,
  ITEM_HIGH_PRIORITY: TEST_UUIDS.generateTestId("item", 5) as string & IsUUID,
};

export const TEST_TAG_IDS = {
  TAG_URGENT: TEST_UUIDS.generateTestId("tag", 1),
  TAG_BUG: TEST_UUIDS.generateTestId("tag", 2),
  TAG_FEATURE: TEST_UUIDS.generateTestId("tag", 3),
  TAG_REVIEW: TEST_UUIDS.generateTestId("tag", 4),
};

export const TEST_AUTOMATION_IDS = {
  AUTOMATION_1: TEST_UUIDS.generateTestId("automation", 1) as string & IsUUID,
  AUTOMATION_2: TEST_UUIDS.generateTestId("automation", 2) as string & IsUUID,
};

export const createTestStatus = (overrides?: Partial<Status>): Status => ({
  id: 1,
  name: "To Do",
  description: "Item is waiting to be processed",
  organizationId: TEST_UUIDS.ORGANIZATION_1,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

export const createTestTag = (overrides?: Partial<Tag>): Tag => ({
  id: TEST_TAG_IDS.TAG_URGENT,
  name: "urgent",
  organizationId: TEST_UUIDS.ORGANIZATION_1,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

export const createTestEmbeddedTag = (
  overrides?: Partial<EmbeddedTag>,
): EmbeddedTag => ({
  id: TEST_TAG_IDS.TAG_URGENT,
  value: "urgent",
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

export const createTestDocument = (
  overrides?: Partial<Document>,
): Document => ({
  id: TEST_UUIDS.generateTestId("doc", 1),
  itemId: TEST_ITEM_IDS.ITEM_1,
  name: "test-document.pdf",
  contentType: "application/pdf",
  size: 1024,
  url: "https://example.com/test-document.pdf",
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

export const createTestItem = (overrides?: Partial<Item>): Item => ({
  id: TEST_ITEM_IDS.ITEM_1,
  organizationId: TEST_UUIDS.ORGANIZATION_1 as string & IsUUID,
  projectId: TEST_UUIDS.PROJECT_1 as string & IsUUID,
  displayId: 1,
  automationId: TEST_AUTOMATION_IDS.AUTOMATION_1,
  clientId: "client-123",
  data: {},
  assignedTo: TEST_UUIDS.USER_1 as string & IsUUID,
  assignedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  locked: false,
  lockedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  priority: 5,
  lastUpdatedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  statusId: 1,
  statusName: "To Do",
  attempts: 0,
  nextReviewDate: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  tags: [],
  ...overrides,
});

export const createTestItemInput = (
  overrides?: Partial<CreateItemInput>,
): CreateItemInput => ({
  organizationId: TEST_UUIDS.ORGANIZATION_1 as string & IsUUID,
  projectId: TEST_UUIDS.PROJECT_1 as string & IsUUID,
  automationId: TEST_AUTOMATION_IDS.AUTOMATION_1,
  clientId: "client-123",
  data: {},
  assignedTo: TEST_UUIDS.USER_1 as string & IsUUID,
  assignedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  priority: 5,
  statusId: 1,
  nextReviewDate: null,
  ...overrides,
});

export const createUpdateItemInput = (
  overrides?: Partial<UpdateItemInput>,
): UpdateItemInput => ({
  data: { updated: true },
  assignedTo: TEST_UUIDS.USER_2 as string & IsUUID,
  priority: 7,
  statusId: 2,
  statusName: "In Progress",
  lastUpdatedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  ...overrides,
});

export const createLockedItem = (overrides?: Partial<Item>): Item =>
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_LOCKED,
    locked: true,
    lockedBy: TEST_UUIDS.USER_2 as string & IsUUID,
    ...overrides,
  });

export const createHighPriorityItem = (overrides?: Partial<Item>): Item =>
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_HIGH_PRIORITY,
    priority: 10,
    ...overrides,
  });

// Create a collection of test items with various states
export const createTestItemCollection = (): Item[] => [
  createTestItem(),
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_2,
    displayId: 2,
    priority: 3,
    statusId: 2,
    statusName: "In Progress",
  }),
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_3,
    displayId: 3,
    priority: 8,
    statusId: 3,
    statusName: "Review",
    tags: [createTestEmbeddedTag()],
  }),
  createLockedItem(),
  createHighPriorityItem(),
];

// Test data for filtering scenarios
export const createFilterTestData = () => ({
  itemsWithTags: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("filter", 1) as string & IsUUID,
      tags: [
        createTestEmbeddedTag({ id: TEST_TAG_IDS.TAG_URGENT, value: "urgent" }),
        createTestEmbeddedTag({ id: TEST_TAG_IDS.TAG_BUG, value: "bug" }),
      ],
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("filter", 2) as string & IsUUID,
      tags: [
        createTestEmbeddedTag({
          id: TEST_TAG_IDS.TAG_FEATURE,
          value: "feature",
        }),
      ],
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("filter", 3) as string & IsUUID,
      tags: [
        createTestEmbeddedTag({ id: TEST_TAG_IDS.TAG_BUG, value: "bug" }),
        createTestEmbeddedTag({ id: TEST_TAG_IDS.TAG_REVIEW, value: "review" }),
      ],
    }),
  ],
  itemsByStatus: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("status", 1) as string & IsUUID,
      statusId: 1,
      statusName: "To Do",
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("status", 2) as string & IsUUID,
      statusId: 2,
      statusName: "In Progress",
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("status", 3) as string & IsUUID,
      statusId: 4,
      statusName: "Done",
    }),
  ],
  itemsByPriority: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("priority", 1) as string & IsUUID,
      priority: 1,
      createdAt: new Date("2024-01-01"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("priority", 2) as string & IsUUID,
      priority: 5,
      createdAt: new Date("2024-01-02"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("priority", 3) as string & IsUUID,
      priority: 10,
      createdAt: new Date("2024-01-03"),
    }),
  ],
  lockedItems: [
    createLockedItem({
      id: TEST_UUIDS.generateTestId("locked", 1) as string & IsUUID,
      lockedBy: TEST_UUIDS.USER_1 as string & IsUUID,
    }),
    createLockedItem({
      id: TEST_UUIDS.generateTestId("locked", 2) as string & IsUUID,
      lockedBy: TEST_UUIDS.USER_2 as string & IsUUID,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("unlocked", 1) as string & IsUUID,
      locked: false,
    }),
  ],
});

// Test scenarios for getNextItem functionality
export const createGetNextItemTestData = () => ({
  // Items for testing priority-based selection
  priorityItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("next", 1) as string & IsUUID,
      priority: 1, // Lowest priority
      locked: false,
      createdAt: new Date("2024-01-01"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("next", 2) as string & IsUUID,
      priority: 5, // Medium priority
      locked: false,
      createdAt: new Date("2024-01-02"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("next", 3) as string & IsUUID,
      priority: 10, // Highest priority
      locked: false,
      createdAt: new Date("2024-01-03"),
    }),
  ],
  // Items for testing lock exclusion
  mixedLockItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("mixed", 1) as string & IsUUID,
      priority: 10,
      locked: true, // Should be excluded
      lockedBy: TEST_UUIDS.USER_2 as string & IsUUID,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("mixed", 2) as string & IsUUID,
      priority: 8,
      locked: false, // Should be selected
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("mixed", 3) as string & IsUUID,
      priority: 9,
      locked: true, // Should be excluded
      lockedBy: TEST_UUIDS.USER_1 as string & IsUUID,
    }),
  ],
  // Items for testing status filtering
  statusFilterItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("sf", 1) as string & IsUUID,
      statusId: 1,
      statusName: "To Do",
      priority: 5,
      locked: false,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("sf", 2) as string & IsUUID,
      statusId: 2,
      statusName: "In Progress",
      priority: 8,
      locked: false,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("sf", 3) as string & IsUUID,
      statusId: 4,
      statusName: "Done",
      priority: 10,
      locked: false,
    }),
  ],
  // Items for testing tag filtering
  tagFilterItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("tf", 1) as string & IsUUID,
      tags: [createTestEmbeddedTag({ value: "urgent" })],
      priority: 5,
      locked: false,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("tf", 2) as string & IsUUID,
      tags: [createTestEmbeddedTag({ value: "bug" })],
      priority: 8,
      locked: false,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("tf", 3) as string & IsUUID,
      tags: [
        createTestEmbeddedTag({ value: "urgent" }),
        createTestEmbeddedTag({ value: "bug" }),
      ],
      priority: 10,
      locked: false,
    }),
  ],
  // Items for testing nextReviewDate filtering
  reviewDateItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("rd", 1) as string & IsUUID,
      nextReviewDate: new Date("2024-01-01"),
      priority: 5,
      locked: false,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("rd", 2) as string & IsUUID,
      nextReviewDate: new Date("2024-12-31"),
      priority: 8,
      locked: false,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("rd", 3) as string & IsUUID,
      nextReviewDate: null,
      priority: 10,
      locked: false,
    }),
  ],
});
