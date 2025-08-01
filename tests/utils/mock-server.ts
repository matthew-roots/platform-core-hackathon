import { setupServer } from "msw/node";
import { Config } from "@roots-ai/platform-types/config";
import { getDecisionTreeHandlers } from "../mocks/decisionTree";

let mockServer: ReturnType<typeof setupServer>;

export function startMockServer(config: Config) {
  if (mockServer) {
    return mockServer;
  }

  const decisionTreeHandlers = getDecisionTreeHandlers(config);

  mockServer = setupServer(...decisionTreeHandlers);
  mockServer.listen({
    onUnhandledRequest: "error",
  });

  return mockServer;
}
