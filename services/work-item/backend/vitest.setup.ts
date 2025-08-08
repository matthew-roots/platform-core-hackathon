import { vi, afterEach } from "vitest";
import { TEST_UUIDS } from "../../../tests/utils/uuid-helpers";
import { SubjectType } from "../../../types/subject";

// Mock Encore.dev modules
vi.mock("encore.dev/log", () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("encore.dev/api", async () => {
  const actual = await vi.importActual("encore.dev/api");
  return {
    ...actual,
    api: vi.fn((_config, handler) => handler),
  };
});

// Mock auth data for testing
export const mockAuthData = {
  userID: TEST_UUIDS.USER_1,
  userType: SubjectType.User,
  tenantId: TEST_UUIDS.TENANT_1,
  projectIds: [TEST_UUIDS.PROJECT_1, TEST_UUIDS.PROJECT_2],
  permissions: [
    "workItems:create",
    "workItems:read",
    "workItems:update",
    "workItems:delete",
    "workItems:list",
  ],
};

// Mock getAuthData from encore
vi.mock("~encore/auth", () => ({
  getAuthData: vi.fn(() => mockAuthData),
}));

// Setup Cosmos DB emulator connection for tests
process.env.COSMOS_ENDPOINT = "https://localhost:8081";
process.env.COSMOS_KEY = "C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==";
process.env.COSMOS_DATABASE = "test-work-items";

// Clean up test data after each test run
afterEach(async () => {
  // This will be implemented later to clean up test data
});