import { vi, afterEach } from "vitest";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { SubjectType } from "@roots-ai/platform-types/subject";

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
// These match the secret names in cosmos.config.ts
process.env.WORKITEM_DB_HOST = "http://localhost:8081";
process.env.WORKITEM_DB_KEY = "C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==";
process.env.WORKITEM_DB_NAME = "test-work-items";

// Disable SSL certificate validation for Cosmos DB emulator
// This is safe for local testing but should never be used in production
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// Flag to indicate we're running with the local emulator which has known limitations
// Integration tests can use this to skip tests that fail due to emulator bugs
process.env.COSMOS_EMULATOR_MODE = 'true';

// Clean up test data after each test run
afterEach(async () => {
  // This will be implemented later to clean up test data
});