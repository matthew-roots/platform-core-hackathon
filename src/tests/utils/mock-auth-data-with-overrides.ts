import { vi } from "vitest";
import { authData } from "!tests/mocks/authData";
import { AuthData } from "@/services/identity/backend/models/models";

export async function mockAuthDataWithOverrides(
  overrides: Partial<AuthData> = {},
) {
  const mockAuthData = {
    ...authData,
    ...overrides,
  } as AuthData;

  const { getAuthData } = await import("~encore/auth");
  vi.mocked(getAuthData).mockReturnValue(mockAuthData);
  return mockAuthData;
}
