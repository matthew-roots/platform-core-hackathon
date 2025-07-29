import { describe, it, expect, beforeEach } from "vitest";
import { graphql, HttpResponse } from "msw";
import {
  CreateDecisionTreeCustomerResponse,
  DecisionTreeCustomer,
} from "@/services/tenant/backend/types/tenant.interfaces";
import { getConfig } from "@/config";
import { generateTestUUID } from "!tests/utils/uuid-helpers";
import { createDecisionTreeCustomer } from "@/services/tenant/backend/utils/tenant.utils";
import { mockServer } from "!tests/utils/mock-server";

const config = await getConfig();
const decisionTree = graphql.link(config.DECISION_TREE_GQL_URL);

describe("Tenant/tenant/utils", () => {
  describe("createDecisionTreeCustomer", () => {
    const mockInput = {
      tenantId: generateTestUUID(),
      name: "Test Customer Name",
    };

    const mockDecisionTreeCustomer: DecisionTreeCustomer = {
      id: mockInput.tenantId,
      name: mockInput.name,
    };

    beforeEach(() => {
      // Reset handlers before each test to ensure clean state
      mockServer.resetHandlers();
    });

    it("should successfully create a decision tree customer", async () => {
      const result = await createDecisionTreeCustomer(mockInput);

      expect(result).toEqual(mockDecisionTreeCustomer);
    });

    it("should handle different customer names", async () => {
      const differentInput = {
        tenantId: "different-created-id",
        name: "Different Customer Name",
      };
      const differentCustomer: DecisionTreeCustomer = {
        id: differentInput.tenantId,
        name: differentInput.name,
      };

      const result = await createDecisionTreeCustomer(differentInput);

      expect(result).toEqual(differentCustomer);
    });

    it("should propagate GraphQL request errors", async () => {
      // Arrange
      mockServer.use(
        decisionTree.mutation("createCustomer", () => {
          return HttpResponse.json(
            {
              errors: [
                {
                  message: "GraphQL request failed",
                  locations: [{ line: 1, column: 1 }],
                  path: ["createCustomer"],
                },
              ],
            },
            { status: 400 },
          );
        }),
      );

      await expect(createDecisionTreeCustomer(mockInput)).rejects.toThrow();
    });

    it("should propagate network errors", async () => {
      mockServer.use(
        decisionTree.mutation("createCustomer", () => {
          return HttpResponse.error();
        }),
      );

      await expect(createDecisionTreeCustomer(mockInput)).rejects.toThrow();
    });

    it("should use correct endpoint URL from config", async () => {
      let capturedUrl = "";
      mockServer.use(
        decisionTree.mutation("createCustomer", ({ request }) => {
          capturedUrl = request.url;
        }),
      );

      await createDecisionTreeCustomer(mockInput);

      expect(capturedUrl).toBe(config.DECISION_TREE_GQL_URL);
    });

    it("should include subscription key in headers", async () => {
      let capturedHeaders: Record<string, string> = {};
      mockServer.use(
        decisionTree.mutation("createCustomer", ({ request }) => {
          request.headers.forEach((value, key) => {
            capturedHeaders[key.toLowerCase()] = value;
          });
        }),
      );

      await createDecisionTreeCustomer(mockInput);

      expect(capturedHeaders).toHaveProperty("ocp-apim-subscription-key");
      expect(capturedHeaders["ocp-apim-subscription-key"]).toBe(
        "mock-DECISION_TREE_SUBSCRIPTION_KEY",
      );
    });

    it("should return the customer data from GraphQL response", async () => {
      // Arrange
      const mockInput = {
        tenantId: "custom-id-123",
        name: "Custom Customer Name",
      };
      const mockCustomer = {
        id: mockInput.tenantId,
        name: mockInput.name,
      };

      const result = await createDecisionTreeCustomer(mockInput);

      expect(result).toEqual(mockCustomer);
    });
  });
});
