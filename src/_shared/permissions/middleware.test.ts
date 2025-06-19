import { describe, it, expect, vi, beforeEach } from "vitest";
import { MiddlewareRequest, Next } from "encore.dev/api";
import { hasPermissionTo } from "@/_shared/permissions/has-permission-to";
import { getAuthDataOrThrow } from "@/_shared/utils";
import { entityServiceMap } from "@/_shared/permissions/entity-service-map";
import { tenantEntity } from "@/_shared/entities";
import { authData } from "!tests/mocks/authData";

// Mock the dependencies before importing the middleware
vi.mock("@/_shared/permissions/has-permission-to");
vi.mock("@/_shared/utils");

describe("permission middleware callback", () => {
  let callback: (req: MiddlewareRequest, next: Next) => Promise<any>;

  beforeEach(async () => {
    vi.clearAllMocks();

    // Setup mocked auth data
    vi.mocked(getAuthDataOrThrow).mockReturnValue(authData);
    // Reset hasPermissionTo to not throw by default
    vi.mocked(hasPermissionTo).mockReturnValue(true);

    // Clear entityServiceMap
    Object.keys(entityServiceMap).forEach((key) => {
      delete entityServiceMap[key];
    });

    // Mock the middleware function to capture the callback
    const middlewareMock = vi.fn((config: any, callbackFn: any) => {
      callback = callbackFn;
      return { config, callback: callbackFn };
    });

    // Override the middleware mock just for this test
    vi.doMock("encore.dev/api", () => ({
      api: vi.fn(),
      APIError: {
        notFound: vi.fn((msg) => new Error(msg)),
        unauthenticated: vi.fn((msg) => new Error(msg)),
        invalidArgument: vi.fn((msg) => new Error(msg)),
        internal: vi.fn((msg) => new Error(msg)),
        permissionDenied: vi.fn((msg) => new Error(msg)),
      },
      middleware: middlewareMock,
      Gateway: vi.fn(),
      authHandler: vi.fn(),
    }));

    // Import the middleware module to trigger the middleware() call
    await import("@/_shared/permissions/middleware");
  });

  const mockNext = vi.fn();

  const mockRequest = {
    requestMeta: {
      api: {
        service: "TestService",
        endpoint: "testEndpoint",
        tags: ["test"],
      },
    },
    stream: {},
    rawRequest: {},
    rawResponse: {},
  } as MiddlewareRequest;

  beforeEach(() => {
    mockNext.mockResolvedValue({ status: 200 });
  });

  it("should warn when no entity:action found in entityServiceMap", async () => {
    const log = await import("encore.dev/log");
    await callback(mockRequest, mockNext);

    expect(log.default.warn).toHaveBeenCalledWith(
      '[middleware:permission] No entity:action found for "TestService:testEndpoint"',
    );
  });

  it("should call next() when no entity:action found", async () => {
    const result = await callback(mockRequest, mockNext);

    expect(mockNext).toHaveBeenCalledWith(mockRequest);
    expect(result).toEqual({ status: 200 });
  });

  it("should call getAuthDataOrThrow when entity:action is found", async () => {
    entityServiceMap["testEndpoint"] = [tenantEntity, "read"];

    await callback(mockRequest, mockNext);

    expect(vi.mocked(getAuthDataOrThrow)).toHaveBeenCalled();
  });

  it("should call hasPermissionTo with correct parameters when entity:action is found", async () => {
    entityServiceMap["testEndpoint"] = [tenantEntity, "read"];

    await callback(mockRequest, mockNext);

    expect(vi.mocked(hasPermissionTo)).toHaveBeenCalledWith(
      authData,
      "read",
      tenantEntity,
    );
  });

  it("should throw error when hasPermissionTo throws", async () => {
    entityServiceMap["testEndpoint"] = [tenantEntity, "read"];
    const permissionError = new Error("Permission denied");
    vi.mocked(hasPermissionTo).mockImplementation(() => {
      throw permissionError;
    });

    await expect(callback(mockRequest, mockNext)).rejects.toThrow(
      "Permission denied",
    );
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("should always call next when no exception is thrown", async () => {
    // Ensure hasPermissionTo doesn't throw for this test
    vi.mocked(hasPermissionTo).mockReturnValue(true);
    // Test both cases: with and without entity mapping
    await callback(mockRequest, mockNext);
    expect(mockNext).toHaveBeenCalledTimes(1);

    // Clear and test with entity mapping
    vi.clearAllMocks();
    vi.mocked(getAuthDataOrThrow).mockReturnValue(authData);
    vi.mocked(hasPermissionTo).mockReturnValue(true);
    mockNext.mockResolvedValue({ status: 200 });
    entityServiceMap["testEndpoint"] = [tenantEntity, "read"];

    await callback(mockRequest, mockNext);
    expect(mockNext).toHaveBeenCalledTimes(1);
  });
});
