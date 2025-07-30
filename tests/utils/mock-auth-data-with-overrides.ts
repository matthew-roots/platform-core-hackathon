import { vi } from "vitest";
import type { AuthData } from "@roots-ai/platform-types/auth";
import { authData } from "../mocks/authData";

export async function mockAuthDataWithOverrides(
  overrides: Partial<AuthData> = {},
) {
  const mockAuthData = {
    ...authData,
    ...overrides,
  } as AuthData;

  const { getAuthData } = await import(
    "@roots-ai/platform-services/encore.gen/auth"
  );
  vi.mocked(getAuthData).mockReturnValue(mockAuthData);
  return mockAuthData;
}
