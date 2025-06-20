import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  CreateDecisionTreeCustomerResponse,
  DecisionTreeCustomer,
} from "@/Tenant/tenant/interfaces";
import {
  DEFAULT_JSON_HEADER,
  SUBSCRIPTION_KEY_HEADER_NAME,
} from "@/_shared/constants";

// Create hoisted mocks
const { mockGql, mockRequestFn } = vi.hoisted(() => ({
  mockGql: vi.fn((strings, ...values) => "mocked-graphql-query"),
  mockRequestFn: vi.fn(),
}));

// Mock graphql-request - only mock what we need
vi.mock("graphql-request", () => ({
  gql: mockGql,
  request: mockRequestFn,
}));

import { createDecisionTreeCustomer } from "@/Tenant/tenant/utils";
import { request } from "graphql-request";

// Get mocked versions
const mockRequest = vi.mocked(request);

describe("Tenant/tenant/utils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the gql mock to ensure it returns the expected value
    mockGql.mockReturnValue("mocked-graphql-query");
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("createDecisionTreeCustomer", () => {
    const mockInput = {
      id: "test-customer-id",
      name: "Test Customer Name",
    };

    const mockDecisionTreeCustomer: DecisionTreeCustomer = {
      id: "created-customer-id",
      name: "Test Customer Name",
    };

    const mockResponse: CreateDecisionTreeCustomerResponse = {
      createCustomer: mockDecisionTreeCustomer,
    };

    it("should successfully create a decision tree customer", async () => {
      // Arrange
      mockRequest.mockResolvedValueOnce(mockResponse);

      // Act
      const result = await createDecisionTreeCustomer(mockInput);

      // Assert
      expect(result).toEqual(mockDecisionTreeCustomer);
      expect(mockRequest).toHaveBeenCalledTimes(1);
    });

    it("should call GraphQL request with correct URL and headers", async () => {
      // Arrange
      mockRequest.mockResolvedValueOnce(mockResponse);

      // Act
      await createDecisionTreeCustomer(mockInput);

      // Assert
      expect(mockRequest).toHaveBeenCalledWith(
        "mock-DECISION_TREE_GQL_URL",
        expect.any(String), // GraphQL mutation
        {
          input: {
            name: mockInput.name,
          },
        },
        {
          ...DEFAULT_JSON_HEADER,
          [SUBSCRIPTION_KEY_HEADER_NAME]: "mock-DECISION_TREE_SUBSCRIPTION_KEY",
        },
      );
    });

    it("should pass only the name field to GraphQL mutation", async () => {
      // Arrange
      mockRequest.mockResolvedValueOnce(mockResponse);

      // Act
      await createDecisionTreeCustomer(mockInput);

      // Assert
      const [, , variables] = mockRequest.mock.calls[0];
      expect(variables).toEqual({
        input: {
          name: mockInput.name,
        },
      });

      // Verify that the id is NOT passed to the GraphQL mutation
      expect((variables as any).input).not.toHaveProperty("id");
    });

    it("should handle different customer names", async () => {
      // Arrange
      const differentInput = {
        id: "different-id",
        name: "Different Customer Name",
      };
      const differentResponse: CreateDecisionTreeCustomerResponse = {
        createCustomer: {
          id: "different-created-id",
          name: "Different Customer Name",
        },
      };
      mockRequest.mockResolvedValueOnce(differentResponse);

      // Act
      const result = await createDecisionTreeCustomer(differentInput);

      // Assert
      expect(result).toEqual(differentResponse.createCustomer);
      const [, , variables] = mockRequest.mock.calls[0];
      expect((variables as any).input.name).toBe("Different Customer Name");
    });

    it("should handle empty customer names", async () => {
      // Arrange
      const emptyNameInput = {
        id: "test-id",
        name: "",
      };
      const emptyNameResponse: CreateDecisionTreeCustomerResponse = {
        createCustomer: {
          id: "created-id",
          name: "",
        },
      };
      mockRequest.mockResolvedValueOnce(emptyNameResponse);

      // Act
      const result = await createDecisionTreeCustomer(emptyNameInput);

      // Assert
      expect(result).toEqual(emptyNameResponse.createCustomer);
      const [, , variables] = mockRequest.mock.calls[0];
      expect((variables as any).input.name).toBe("");
    });

    it("should handle special characters in customer names", async () => {
      // Arrange
      const specialCharsInput = {
        id: "special-id",
        name: "Test Customer with Special Chars: @#$%^&*()",
      };
      const specialCharsResponse: CreateDecisionTreeCustomerResponse = {
        createCustomer: {
          id: "special-created-id",
          name: "Test Customer with Special Chars: @#$%^&*()",
        },
      };
      mockRequest.mockResolvedValueOnce(specialCharsResponse);

      // Act
      const result = await createDecisionTreeCustomer(specialCharsInput);

      // Assert
      expect(result).toEqual(specialCharsResponse.createCustomer);
      const [, , variables] = mockRequest.mock.calls[0];
      expect((variables as any).input.name).toBe(
        "Test Customer with Special Chars: @#$%^&*()",
      );
    });

    it("should handle unicode characters in customer names", async () => {
      // Arrange
      const unicodeInput = {
        id: "unicode-id",
        name: "Test Customer 测试客户 🚀",
      };
      const unicodeResponse: CreateDecisionTreeCustomerResponse = {
        createCustomer: {
          id: "unicode-created-id",
          name: "Test Customer 测试客户 🚀",
        },
      };
      mockRequest.mockResolvedValueOnce(unicodeResponse);

      // Act
      const result = await createDecisionTreeCustomer(unicodeInput);

      // Assert
      expect(result).toEqual(unicodeResponse.createCustomer);
      const [, , variables] = mockRequest.mock.calls[0];
      expect((variables as any).input.name).toBe("Test Customer 测试客户 🚀");
    });

    it("should propagate GraphQL request errors", async () => {
      // Arrange
      const graphqlError = new Error("GraphQL request failed");
      mockRequest.mockRejectedValueOnce(graphqlError);

      // Act & Assert
      await expect(createDecisionTreeCustomer(mockInput)).rejects.toThrow(
        "GraphQL request failed",
      );
    });

    it("should propagate network errors", async () => {
      // Arrange
      const networkError = new Error("Network error");
      mockRequest.mockRejectedValueOnce(networkError);

      // Act & Assert
      await expect(createDecisionTreeCustomer(mockInput)).rejects.toThrow(
        "Network error",
      );
    });

    it("should use correct endpoint URL from secrets", async () => {
      // Arrange
      mockRequest.mockResolvedValueOnce(mockResponse);

      // Act
      await createDecisionTreeCustomer(mockInput);

      // Assert
      const [url] = mockRequest.mock.calls[0];
      expect(url).toBe("mock-DECISION_TREE_GQL_URL");
    });

    it("should use correct subscription key from secrets", async () => {
      // Arrange
      mockRequest.mockResolvedValueOnce(mockResponse);

      // Act
      await createDecisionTreeCustomer(mockInput);

      // Assert
      const [, , , headers] = mockRequest.mock.calls[0];
      expect(headers[SUBSCRIPTION_KEY_HEADER_NAME]).toBe(
        "mock-DECISION_TREE_SUBSCRIPTION_KEY",
      );
    });

    it("should return the customer data from GraphQL response", async () => {
      // Arrange
      const customResponse: CreateDecisionTreeCustomerResponse = {
        createCustomer: {
          id: "custom-id-123",
          name: "Custom Customer Name",
        },
      };
      mockRequest.mockResolvedValueOnce(customResponse);

      // Act
      const result = await createDecisionTreeCustomer(mockInput);

      // Assert
      expect(result).toEqual(customResponse.createCustomer);
      expect(result.id).toBe("custom-id-123");
      expect(result.name).toBe("Custom Customer Name");
    });
  });
});
