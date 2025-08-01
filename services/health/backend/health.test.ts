import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { db, work_item } from "~encore/clients";
import { HealthCheckStatus } from "@roots-ai/platform-types/health-check";
import { check } from "./health";

// Mock the clients
vi.mock("~encore/clients", () => ({
  db: {
    healthCheck: vi.fn(),
  },
  work_item: {
    healthCheck: vi.fn(),
  },
}));

// Mock the Express-like request/response objects
const createMockRequest = () =>
  ({
    method: "GET",
    url: "/health-check",
    headers: {},
  }) as any;

const createMockResponse = () => {
  const mockResponse = {
    writeHead: vi.fn(),
    end: vi.fn(),
    statusCode: 200,
    headers: {},
  };
  return mockResponse as any;
};

describe("Health Check API", () => {
  const mockDb = vi.mocked(db);
  const mockWorkItem = vi.mocked(work_item);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("check endpoint", () => {
    it("should return healthy status when all services are healthy", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(200, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.healthy,
        info: {
          database: HealthCheckStatus.healthy,
          workItem: HealthCheckStatus.healthy,
        },
        error: undefined,
        dependencies: {
          db: true,
          workItem: true,
        },
      });
    });

    it("should return unhealthy status when database is unhealthy", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.unhealthy,
        info: {},
        error: "Database connection failed",
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
          workItem: HealthCheckStatus.healthy,
        },
        error: undefined,
        dependencies: {
          db: false,
          workItem: true,
        },
      });
    });

    it("should return unhealthy status when work item service is unhealthy", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.unhealthy,
        info: {},
        error: "Work item service unavailable",
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.healthy,
          workItem: HealthCheckStatus.unhealthy,
        },
        error: undefined,
        dependencies: {
          db: true,
          workItem: false,
        },
      });
    });

    it("should return unhealthy status when both services are unhealthy", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.unhealthy,
        info: {},
        error: "Database connection failed",
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.unhealthy,
        info: {},
        error: "Work item service unavailable",
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
          workItem: HealthCheckStatus.unhealthy,
        },
        error: undefined,
        dependencies: {
          db: false,
          workItem: false,
        },
      });
    });

    it("should handle database service rejection", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockRejectedValue(
        new Error("Database connection timeout"),
      );

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
          workItem: HealthCheckStatus.healthy,
        },
        error: "Database connection timeout",
        dependencies: {
          db: false,
          workItem: true,
        },
      });
    });

    it("should handle work item service rejection", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      mockWorkItem.healthCheck.mockRejectedValue(
        new Error("Work item service timeout"),
      );

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.healthy,
          workItem: HealthCheckStatus.unhealthy,
        },
        error: "Work item service timeout",
        dependencies: {
          db: true,
          workItem: false,
        },
      });
    });

    it("should handle both services rejecting", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockRejectedValue(
        new Error("Database connection timeout"),
      );
      mockWorkItem.healthCheck.mockRejectedValue(
        new Error("Work item service timeout"),
      );

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
          workItem: HealthCheckStatus.unhealthy,
        },
        error: "Database connection timeout, Work item service timeout",
        dependencies: {
          db: false,
          workItem: false,
        },
      });
    });

    it("should handle non-Error rejection types", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockRejectedValue("String error");
      mockWorkItem.healthCheck.mockRejectedValue({ custom: "error object" });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
          workItem: HealthCheckStatus.unhealthy,
        },
        error: "String error, [object Object]",
        dependencies: {
          db: false,
          workItem: false,
        },
      });
    });

    it("should handle services returning additional info", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {
          connection: HealthCheckStatus.healthy,
          pool: HealthCheckStatus.healthy,
        },
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {
          version: HealthCheckStatus.healthy,
          uptime: HealthCheckStatus.healthy,
        },
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(200, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.healthy,
        info: {
          database: HealthCheckStatus.healthy,
          workItem: HealthCheckStatus.healthy,
        },
        error: undefined,
        dependencies: {
          db: true,
          workItem: true,
        },
      });
    });

    it("should handle mixed healthy and unhealthy responses", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.unhealthy,
        info: {
          connection: HealthCheckStatus.unhealthy,
        },
        error: "Database is degraded",
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {
          queue: HealthCheckStatus.healthy,
        },
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(503, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
          workItem: HealthCheckStatus.healthy,
        },
        error: undefined,
        dependencies: {
          db: false,
          workItem: true,
        },
      });
    });

    it("should handle empty service responses", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockResponse.writeHead).toHaveBeenCalledWith(200, {
        "Content-Type": "application/json",
      });

      const responseBody = JSON.parse(mockResponse.end.mock.calls[0][0]);
      expect(responseBody).toEqual({
        status: HealthCheckStatus.healthy,
        info: {
          database: HealthCheckStatus.healthy,
          workItem: HealthCheckStatus.healthy,
        },
        error: undefined,
        dependencies: {
          db: true,
          workItem: true,
        },
      });
    });

    it("should handle API calls and verify they are called correctly", async () => {
      // Arrange
      const mockRequest = createMockRequest();
      const mockResponse = createMockResponse();

      mockDb.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      mockWorkItem.healthCheck.mockResolvedValue({
        status: HealthCheckStatus.healthy,
        info: {},
      });

      // Act
      await check(mockRequest, mockResponse);

      // Assert
      expect(mockDb.healthCheck).toHaveBeenCalledTimes(1);
      expect(mockWorkItem.healthCheck).toHaveBeenCalledTimes(1);
      expect(mockDb.healthCheck).toHaveBeenCalledWith();
      expect(mockWorkItem.healthCheck).toHaveBeenCalledWith();
    });
  });
});
