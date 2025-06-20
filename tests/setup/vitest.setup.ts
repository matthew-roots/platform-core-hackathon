// Global test setup for unit tests
import { vi, beforeAll, afterAll } from "vitest";
// import { config } from "dotenv";
// import { mockServer } from "!tests/utils/mock-server";
import { authData } from "!tests/mocks/authData";

// Load test environment variables
// config({ path: ".env.test" });

// Setup mock server
// beforeAll(async () => {
//   // mockServer.listen({ onUnhandledRequest: "warn" });
// });

// afterAll(async () => {
//   // mockServer.close();
// });

// Mock Encore.dev modules
vi.mock("encore.dev/log", () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
    with: vi.fn(() => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    })),
  },
}));

vi.mock("encore.dev/api", () => ({
  api: vi.fn(),
  APIError: {
    notFound: vi.fn((msg) => new Error(msg)),
    unauthenticated: vi.fn((msg) => new Error(msg)),
    invalidArgument: vi.fn((msg) => new Error(msg)),
    internal: vi.fn((msg) => new Error(msg)),
    permissionDenied: vi.fn((msg) => new Error(msg)),
  },
  middleware: vi.fn(),
  Gateway: vi.fn(),
  authHandler: vi.fn(),
}));

vi.mock("encore.dev/config", () => ({
  secret: vi.fn((name) => () => `mock-${name}`),
}));

vi.mock("~encore/auth", () => ({
  getAuthData: vi.fn(() => authData),
}));
