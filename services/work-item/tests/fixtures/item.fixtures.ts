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
import { ItemStatus } from "@/db/client/enums";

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
  assignedTo: TEST_UUIDS.USER_1 as string & IsUUID,
  assignedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  lastUpdatedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  status: ItemStatus.QUEUED,
  createdAt: new Date(),
  updatedAt: new Date(),
  tags: [],
  agentSummary: null,
  agentProcessingTime: null,
  assignedToUser: {
    id: TEST_UUIDS.USER_1 as string & IsUUID,
    firstName: "Test",
    lastName: "User",
    email: "test@example.com",
  },
  documents: [],
  itemReviews: [],
  ...overrides,
});

export const createTestItemInput = (
  overrides?: Partial<CreateItemInput>,
): CreateItemInput => ({
  organizationId: TEST_UUIDS.ORGANIZATION_1 as string & IsUUID,
  projectId: TEST_UUIDS.PROJECT_1 as string & IsUUID,
  flowExecutionId: TEST_UUIDS.generateTestId("flow", 1) as string & IsUUID,
  assignedTo: TEST_UUIDS.USER_1 as string & IsUUID,
  assignedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  status: ItemStatus.QUEUED,
  ...overrides,
});

export const createUpdateItemInput = (
  overrides?: Partial<UpdateItemInput>,
): UpdateItemInput => ({
  assignedTo: TEST_UUIDS.USER_2 as string & IsUUID,
  status: ItemStatus.IN_PROGRESS,
  lastUpdatedBy: TEST_UUIDS.USER_1 as string & IsUUID,
  ...overrides,
});

export const createLockedItem = (overrides?: Partial<Item>): Item =>
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_LOCKED,
    ...overrides,
  });

export const createHighPriorityItem = (overrides?: Partial<Item>): Item =>
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_HIGH_PRIORITY,
    ...overrides,
  });

// Create a collection of test items with various states
export const createTestItemCollection = (): Item[] => [
  createTestItem(),
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_2,
    displayId: 2,
    status: ItemStatus.IN_PROGRESS,
  }),
  createTestItem({
    id: TEST_ITEM_IDS.ITEM_3,
    displayId: 3,
    status: ItemStatus.REVIEW,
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
      status: ItemStatus.QUEUED,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("status", 2) as string & IsUUID,
      status: ItemStatus.IN_PROGRESS,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("status", 3) as string & IsUUID,
      status: ItemStatus.COMPLETE,
    }),
  ],
  itemsByPriority: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("priority", 1) as string & IsUUID,
      createdAt: new Date("2024-01-01"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("priority", 2) as string & IsUUID,
      createdAt: new Date("2024-01-02"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("priority", 3) as string & IsUUID,
      createdAt: new Date("2024-01-03"),
    }),
  ],
});

// Test scenarios for getNextItem functionality
export const createGetNextItemTestData = () => ({
  // Items for testing priority-based selection
  priorityItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("next", 1) as string & IsUUID,
      createdAt: new Date("2024-01-01"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("next", 2) as string & IsUUID,
      createdAt: new Date("2024-01-02"),
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("next", 3) as string & IsUUID,
      createdAt: new Date("2024-01-03"),
    }),
  ],
  // Items for testing status filtering
  statusFilterItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("sf", 1) as string & IsUUID,
      status: ItemStatus.QUEUED,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("sf", 2) as string & IsUUID,
      status: ItemStatus.IN_PROGRESS,
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("sf", 3) as string & IsUUID,
      status: ItemStatus.COMPLETE,
    }),
  ],
  // Items for testing tag filtering
  tagFilterItems: [
    createTestItem({
      id: TEST_UUIDS.generateTestId("tf", 1) as string & IsUUID,
      tags: [createTestEmbeddedTag({ value: "urgent" })],
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("tf", 2) as string & IsUUID,
      tags: [createTestEmbeddedTag({ value: "bug" })],
    }),
    createTestItem({
      id: TEST_UUIDS.generateTestId("tf", 3) as string & IsUUID,
      tags: [
        createTestEmbeddedTag({ value: "urgent" }),
        createTestEmbeddedTag({ value: "bug" }),
      ],
    }),
  ],
});
