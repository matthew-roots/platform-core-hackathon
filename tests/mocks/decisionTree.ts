import { graphql, HttpResponse } from "msw";
import type { Config } from "@roots-ai/platform-types/config";

export function getDecisionTreeHandlers(config: Config) {
  const decisionTree = graphql.link(config.DECISION_TREE_GQL_URL);

  return [
    decisionTree.mutation("createCustomer", async ({ variables }) => {
      // Mock the response for the createCustomer mutation
      return HttpResponse.json({
        data: {
          createCustomer: {
            id: variables.input.organizationId,
            name: variables.input.name,
          },
        },
      });
    }),
  ];
}
