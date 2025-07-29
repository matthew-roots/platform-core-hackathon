import { setupServer } from "msw/node";
import { decisionTreeHandlers } from "!tests/mocks/decisionTree";

export const mockServer = setupServer(...decisionTreeHandlers);
