import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthData } from "@/services/identity/backend/models/models";
import { tenantEntity } from "@/libraries/permissions/entities";
import { hasPermissionTo } from "@/libraries/permissions/has-permission-to";
import { authData } from "!tests/mocks/authData";

describe("hasPermissionTo", () => {
  let mockAuthData: AuthData;

  beforeEach(() => {
    vi.clearAllMocks();

    mockAuthData = {
      ...authData,
      permissions: ["tenant:read"],
    };
  });

  it("should throw error when action is invalid", async () => {
    expect(() =>
      hasPermissionTo(mockAuthData, "invalidAction", tenantEntity),
    ).toThrow();
  });

  it("should allow action when user has direct permission", async () => {
    expect(() =>
      hasPermissionTo(mockAuthData, "read", tenantEntity),
    ).not.toThrow();
  });

  it("should throw error when user lacks permission", async () => {
    expect(() =>
      hasPermissionTo(mockAuthData, "delete", tenantEntity),
    ).toThrow();
  });

  it("should return true when user has direct permission", async () => {
    expect(hasPermissionTo(mockAuthData, "read", tenantEntity, false)).toBe(
      true,
    );
  });

  it("should return false when user lacks permission", async () => {
    expect(hasPermissionTo(mockAuthData, "delete", tenantEntity, false)).toBe(
      false,
    );
  });
});
