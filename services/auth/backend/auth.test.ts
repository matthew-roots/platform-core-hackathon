import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { APIError, ErrCode } from "encore.dev/api";
import { gateway, validateAuth } from "./auth";
import { getAuthDataFromApiKey } from "@/services/identity/backend/services/api-key.service";
import { tokenService } from "@/services/identity/backend/services/token.service";
import { extractTokenFromHeader } from "@/services/identity/backend/utils/token.utils";
import { authData } from "!tests/mocks/authData";
import { SubjectType } from "@/services/identity/backend/models/models";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

// Mock dependencies
vi.mock("@/services/identity/backend/services/api-key.service");
vi.mock("@/services/identity/backend/services/token.service");
vi.mock("@/services/identity/backend/utils/token.utils");

// Get mocked versions
const mockGetAuthDataFromApiKey = vi.mocked(getAuthDataFromApiKey);
const mockTokenService = vi.mocked(tokenService);
const mockExtractTokenFromHeader = vi.mocked(extractTokenFromHeader);

describe("Auth Handler", () => {
  const mockTokenAuthData = {
    ...authData,
    expires: new Date(Date.now() + 3600000),
    audience: "https://platform.rootsautomation.com",
  };

  const mockApiKeyAuthData = {
    ...authData,
    userType: SubjectType.ApiKey,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Gateway Creation", () => {
    it("should create gateway with auth handler", () => {
      expect(gateway).toBeDefined();
    });
  });

  describe("Token Authentication Flow", () => {
    it("should successfully authenticate with valid bearer token", async () => {
      mockExtractTokenFromHeader.mockReturnValue("valid-token");
      mockTokenService.getAuthDataFromAccessToken.mockResolvedValue(
        mockTokenAuthData,
      );

      const result = await validateAuth({
        authorization: "Bearer valid-token",
      });

      expect(result).toEqual(mockTokenAuthData);
      expect(mockExtractTokenFromHeader).toHaveBeenCalledWith(
        "Bearer valid-token",
      );
      expect(mockTokenService.getAuthDataFromAccessToken).toHaveBeenCalledWith(
        "valid-token",
      );
    });

    it("should handle token extraction errors", async () => {
      mockExtractTokenFromHeader.mockImplementation(() => {
        throw APIError.unauthenticated("Invalid token format");
      });

      await expect(
        validateAuth({
          authorization: "Bearer malformed",
        }),
      ).rejects.toThrow("Invalid token format");

      expect(mockExtractTokenFromHeader).toHaveBeenCalledWith(
        "Bearer malformed",
      );
      expect(
        mockTokenService.getAuthDataFromAccessToken,
      ).not.toHaveBeenCalled();
    });

    it("should handle token authentication errors", async () => {
      mockExtractTokenFromHeader.mockReturnValue("expired-token");
      mockTokenService.getAuthDataFromAccessToken.mockRejectedValue(
        APIError.unauthenticated("Token expired"),
      );

      await expect(
        validateAuth({
          authorization: "Bearer expired-token",
        }),
      ).rejects.toThrow("Token expired");

      expect(mockExtractTokenFromHeader).toHaveBeenCalledWith(
        "Bearer expired-token",
      );
      expect(mockTokenService.getAuthDataFromAccessToken).toHaveBeenCalledWith(
        "expired-token",
      );
    });
  });

  describe("API Key Authentication Flow", () => {
    it("should successfully authenticate with valid API key", async () => {
      mockGetAuthDataFromApiKey.mockResolvedValue(mockApiKeyAuthData);

      const result = await validateAuth({
        apiKey: "valid-api-key-123",
      });

      expect(result).toEqual(mockApiKeyAuthData);
      expect(mockGetAuthDataFromApiKey).toHaveBeenCalledWith({
        apiKey: "valid-api-key-123",
      });
      expect(
        mockTokenService.getAuthDataFromAccessToken,
      ).not.toHaveBeenCalled();
    });

    it("should handle API key authentication errors", async () => {
      mockGetAuthDataFromApiKey.mockRejectedValue(
        APIError.unauthenticated("Invalid API key"),
      );

      await expect(
        validateAuth({
          apiKey: "invalid-api-key",
        }),
      ).rejects.toThrow("Invalid API key");

      expect(mockGetAuthDataFromApiKey).toHaveBeenCalledWith({
        apiKey: "invalid-api-key",
      });
      expect(
        mockTokenService.getAuthDataFromAccessToken,
      ).not.toHaveBeenCalled();
    });
  });

  describe("Error Propagation", () => {
    it("should properly propagate APIError types", async () => {
      await expect(validateAuth({})).rejects.toMatchObject({
        code: "unauthenticated",
        message: "No authentication method provided",
      });
    });

    it("should hide details of internal errors", async () => {
      mockExtractTokenFromHeader.mockReturnValue("internal-error-token");
      mockTokenService.getAuthDataFromAccessToken.mockRejectedValue(
        new Error("Internal server error"),
      );

      await expect(
        validateAuth({
          authorization: "Bearer internal-error-token",
        }),
      ).rejects.toThrow();

      try {
        await validateAuth({
          authorization: "Bearer internal-error-token",
        });
      } catch (error) {
        expect(error).toBeInstanceOf(APIError);

        const e = error as APIError;
        expect(e.message).toBe("Authentication failed");
        expect(e.code).toBe(ErrCode.Internal);
      }
    });
  });

  describe("Data Integrity", () => {
    it("should handle different subject types correctly", async () => {
      const userTokenData = {
        ...mockTokenAuthData,
        userType: SubjectType.User,
      };
      mockExtractTokenFromHeader.mockReturnValue("user-token");
      mockTokenService.getAuthDataFromAccessToken.mockResolvedValue(
        userTokenData,
      );

      const result = await validateAuth({
        authorization: "Bearer user-token",
      });

      expect(result!.userType).toBe(SubjectType.User);
    });

    it("should handle multiple project IDs", async () => {
      const multiProjectData = {
        ...mockApiKeyAuthData,
        projectIds: [
          TEST_UUIDS.PROJECT_1,
          TEST_UUIDS.PROJECT_2,
          TEST_UUIDS.DEFAULT_PROJECT,
        ],
      };
      mockGetAuthDataFromApiKey.mockResolvedValue(multiProjectData);

      const result = await validateAuth({
        apiKey: "multi-project-key",
      });

      expect(result!.projectIds).toHaveLength(3);
      expect(result!.projectIds).toContain(TEST_UUIDS.PROJECT_1);
      expect(result!.projectIds).toContain(TEST_UUIDS.PROJECT_2);
      expect(result!.projectIds).toContain(TEST_UUIDS.DEFAULT_PROJECT);
    });

    it("should handle empty permissions array", async () => {
      const noPermissionsData = { ...mockApiKeyAuthData, permissions: [] };
      mockGetAuthDataFromApiKey.mockResolvedValue(noPermissionsData);

      const result = await validateAuth({
        apiKey: "no-permissions-key",
      });

      expect(result!.permissions).toEqual([]);
    });
  });
});
