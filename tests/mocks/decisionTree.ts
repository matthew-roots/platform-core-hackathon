import { graphql, HttpResponse } from "msw";
import { getConfig } from "@/_shared/config";

const config = await getConfig();
const decisionTree = graphql.link(config.DECISION_TREE_GQL_URL);

export const decisionTreeHandlers = [
  decisionTree.mutation("createCustomer", async ({ variables }) => {
    // Mock the response for the createCustomer mutation
    return HttpResponse.json({
      data: {
        createCustomer: {
          id: variables.input.tenantId,
          name: variables.input.name,
        },
      },
    });
  }),
];
