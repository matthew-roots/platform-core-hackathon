/**
 * Test Setup for Intelligence Service API Tests
 * Configures mocks and test environment
 */

import { vi, beforeAll, afterAll } from 'vitest';

// Mock Encore dependencies
vi.mock('~encore/auth', () => ({
  getAuthData: vi.fn(() => ({
    userID: 'test-user-123',
    organizationID: 'test-organization-123',
    roles: ['user'],
    permissions: ['read', 'write'],
    organizationId: 'test-organization-123',
    userId: 'test-user-123'
  }))
}));

vi.mock('~encore/clients', () => ({
  workflow: {
    validate: vi.fn(),
    create: vi.fn(),
    simulate: vi.fn()
  }
}));

vi.mock('encore.dev/log', () => ({
  default: {
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  }
}));

vi.mock('encore.dev/api', () => ({
  api: vi.fn(),
  APIError: {
    unauthenticated: (msg: string) => new Error(`Unauthenticated: ${msg}`),
    invalidArgument: (msg: string) => new Error(`Invalid argument: ${msg}`),
    notFound: (msg: string) => new Error(`Not found: ${msg}`),
    permissionDenied: (msg: string) => new Error(`Permission denied: ${msg}`)
  },
  ErrCode: {
    Unauthenticated: 'UNAUTHENTICATED',
    InvalidArgument: 'INVALID_ARGUMENT',
    NotFound: 'NOT_FOUND',
    PermissionDenied: 'PERMISSION_DENIED'
  }
}));

vi.mock('encore.dev/service', () => ({
  service: vi.fn(() => ({}))
}));

// Mock LLM services
vi.mock('@/services/llm.service', () => ({
  LLMService: vi.fn().mockImplementation(() => ({
    generateCompletion: vi.fn(),
    generateStream: vi.fn()
  }))
}));

// Mock Redis
vi.mock('redis', () => ({
  createClient: vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    exists: vi.fn(),
    expire: vi.fn()
  }))
}));

beforeAll(() => {
  // Set up test environment variables
  process.env.NODE_ENV = 'test';
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_MODEL = 'gpt-4';
  process.env.REDIS_HOST = 'localhost';
  process.env.REDIS_PORT = '6379';
});

afterAll(() => {
  vi.restoreAllMocks();
});
