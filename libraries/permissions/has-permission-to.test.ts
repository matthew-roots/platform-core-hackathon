import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AuthData } from "@roots-ai/platform-types/auth";
import { organizationEntity } from "./entities";
import { hasPermissionTo } from "./has-permission-to";
import { authData } from "!tests/mocks/authData";

describe("hasPermissionTo", () => {
  let mockAuthData: AuthData;

  beforeEach(() => {
    vi.clearAllMocks();

    mockAuthData = {
      ...authData,
      permissions: ["organization:read"],
    };
  });

  it("should throw error when action is invalid", async () => {
    expect(() =>
      hasPermissionTo(mockAuthData, "invalidAction", organizationEntity),
    ).toThrow();
  });

  it("should allow action when user has direct permission", async () => {
    expect(() =>
      hasPermissionTo(mockAuthData, "read", organizationEntity),
    ).not.toThrow();
  });

  it("should throw error when user lacks permission", async () => {
    expect(() =>
      hasPermissionTo(mockAuthData, "delete", organizationEntity),
    ).toThrow();
  });

  it("should return true when user has direct permission", async () => {
    expect(
      hasPermissionTo(mockAuthData, "read", organizationEntity, false),
    ).toBe(true);
  });

  it("should return false when user lacks permission", async () => {
    expect(
      hasPermissionTo(mockAuthData, "delete", organizationEntity, false),
    ).toBe(false);
  });
});
