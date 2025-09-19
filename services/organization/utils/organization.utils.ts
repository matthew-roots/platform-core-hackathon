import { secret } from "encore.dev/config";
import { gql, request } from "graphql-request";
import { getConfig } from "@/config";
import {
  DEFAULT_JSON_HEADER,
  SUBSCRIPTION_KEY_HEADER_NAME,
} from "@roots-ai/platform-libraries/constants/constants";
import {
  CreateDecisionTreeCustomerResponse,
  DecisionTreeCustomer,
} from "@/organization/organization.interfaces";

const config = await getConfig();
const DECISION_TREE_GQL_URL = config.DECISION_TREE_GQL_URL;
const DECISION_TREE_SUBSCRIPTION_KEY = secret("DECISION_TREE_SUBSCRIPTION_KEY");

export async function createDecisionTreeCustomer(data: {
  organizationId: string;
  name: string;
}): Promise<DecisionTreeCustomer> {
  const createDecisionTreeCustomerMutation = gql`
    mutation createCustomer($input: CustomerCreateInput!) {
      createCustomer(input: $input) {
        id
        name
      }
    }
  `;

  const customer = await request<CreateDecisionTreeCustomerResponse>(
    DECISION_TREE_GQL_URL,
    createDecisionTreeCustomerMutation,
    {
      input: {
        organizationId: data.organizationId,
        name: data.name,
      },
    },
    {
      ...DEFAULT_JSON_HEADER,
      [SUBSCRIPTION_KEY_HEADER_NAME]: DECISION_TREE_SUBSCRIPTION_KEY(),
    },
  );

  return customer.createCustomer;
}
