import { describe, it, expect, vi } from "vitest";
import { graphql, HttpResponse } from "msw";
import { DecisionTreeCustomer } from "@/organization/organization.interfaces";
import { getConfig } from "@/config";
import { generateTestUUID } from "!tests/utils/uuid-helpers";
import { createDecisionTreeCustomer } from "@/organization/utils/organization.utils";
import { startMockServer } from "!tests/utils/mock-server";

const config = await getConfig();
const mockServer = startMockServer(config);

describe("Organization/organization/utils", () => {
  describe("createDecisionTreeCustomer", () => {
    const mockInput = {
      organizationId: generateTestUUID(),
      name: "Test Customer Name",
    };

    const mockDecisionTreeCustomer: DecisionTreeCustomer = {
      id: mockInput.organizationId,
      name: mockInput.name,
    };

    it("should successfully create a decision tree customer", async () => {
      const result = await createDecisionTreeCustomer(mockInput);

      expect(result).toEqual(mockDecisionTreeCustomer);
    });

    it("should handle different customer names", async () => {
      const differentInput = {
        organizationId: "different-created-id",
        name: "Different Customer Name",
      };
      const differentCustomer: DecisionTreeCustomer = {
        id: differentInput.organizationId,
        name: differentInput.name,
      };

      const result = await createDecisionTreeCustomer(differentInput);

      expect(result).toEqual(differentCustomer);
    });

    it("should propagate GraphQL request errors", async () => {
      mockServer.use(
        graphql.mutation("createCustomer", () => {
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
        graphql.mutation("createCustomer", () => {
          return HttpResponse.error();
        }),
      );

      await expect(createDecisionTreeCustomer(mockInput)).rejects.toThrow();
    });

    it("should use correct endpoint URL from config", async () => {
      let capturedUrl = "";
      mockServer.use(
        graphql.mutation("createCustomer", ({ request }) => {
          capturedUrl = request.url;
        }),
      );

      await createDecisionTreeCustomer(mockInput);

      expect(capturedUrl).toBe(config.DECISION_TREE_GQL_URL);
    });

    it("should include subscription key in headers", async () => {
      let capturedHeaders: Record<string, string> = {};

      vi.mock("encore.dev/config", () => ({
        secret: vi.fn((name) => () => `mock-${name}`),
      }));

      mockServer.use(
        graphql.mutation("createCustomer", ({ request }) => {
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
        organizationId: "custom-id-123",
        name: "Custom Customer Name",
      };
      const mockCustomer = {
        id: mockInput.organizationId,
        name: mockInput.name,
      };

      const result = await createDecisionTreeCustomer(mockInput);

      expect(result).toEqual(mockCustomer);
    });
  });
});
