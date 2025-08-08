import { vi } from "vitest";
import { TEST_UUIDS } from "../../../../../tests/utils/uuid-helpers";
import { SubjectType } from "../../../../../types/subject";
// AuthData type definition
interface AuthData {
  userID: string;
  userType: any;
  tenantId: string;
  projectIds: string[];
  permissions: string[];
}

export const defaultMockAuthData: AuthData = {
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

/**
 * Mock auth data with overrides for specific test scenarios
 */
export async function mockAuthDataWithOverrides(overrides: Partial<AuthData> = {}) {
  const mockAuthData = { ...defaultMockAuthData, ...overrides };
  
  // Mock the getAuthData function from encore
  const { getAuthData } = await import("~encore/auth");
  vi.mocked(getAuthData).mockReturnValue(mockAuthData);
  
  // Also mock the getAuthDataOrThrow function
  const authUtils = await import("@/auth/backend/utils/check-access");
  vi.mocked(authUtils.getAuthDataOrThrow).mockReturnValue(mockAuthData);
  
  return mockAuthData;
}

/**
 * Clear all auth mocks
 */
export function clearAuthMocks() {
  vi.clearAllMocks();
}

/**
 * Mock auth data for a different tenant
 */
export function mockDifferentTenantAuth() {
  return mockAuthDataWithOverrides({
    tenantId: TEST_UUIDS.generateTestId("tenant", 99),
    projectIds: [TEST_UUIDS.generateTestId("project", 99)],
  });
}

/**
 * Mock auth data with no permissions
 */
export function mockNoPermissionsAuth() {
  return mockAuthDataWithOverrides({
    permissions: [],
  });
}

/**
 * Mock auth data with limited permissions
 */
export function mockReadOnlyAuth() {
  return mockAuthDataWithOverrides({
    permissions: ["workItems:read", "workItems:list"],
  });
}

/**
 * Mock auth data for a system user
 */
export function mockSystemUserAuth() {
  return mockAuthDataWithOverrides({
    userID: TEST_UUIDS.SYSTEM_USER,
    userType: SubjectType.System,
    permissions: [
      "workItems:create",
      "workItems:read",
      "workItems:update",
      "workItems:delete",
      "workItems:list",
      "workItems:admin",
    ],
  });
}