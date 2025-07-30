// Global test setup for unit tests
import { vi, beforeAll, afterEach, afterAll } from "vitest";
import { startMockServer } from "!tests/utils/mock-server";
import { authData } from "!tests/mocks/authData";
import { getConfig } from "@/config";

const config = await getConfig();
const mockServer = startMockServer(config);

afterEach(() => mockServer.resetHandlers());
afterAll(() => mockServer.close());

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

vi.mock("encore.dev/config", () => ({
  secret: vi.fn((name) => () => `mock-${name}`),
}));

vi.mock("~encore/auth", () => ({
  getAuthData: vi.fn(() => authData),
}));
