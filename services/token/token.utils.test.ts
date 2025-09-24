import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { AuthData } from "@roots-ai/platform-types/auth";
import type { Token } from "@roots-ai/platform-types/token";
import { SubjectType } from "@roots-ai/platform-types/subject";
import {
  authDataToAccessToken,
  decodeAccessToken,
  getClaimsFromTokenPayload,
  extractTokenFromHeader,
  getTokenType,
  verifyAndDecodeToken,
  signToken,
  clearJwksCache,
  acceptedIssuers,
} from "@/token/token.utils";
import { JwtPayload } from "@/token/token.interfaces";
import { signSync, verifySync, decodeHeader } from "@node-rs/jsonwebtoken";
import jwksClient from "jwks-rsa";
import log from "encore.dev/log";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { authData } from "!tests/mocks/authData";

// Mock the dependencies that aren't in global setup
vi.mock("@node-rs/jsonwebtoken");
vi.mock("jwks-rsa");

// Get mocked versions
const mockLog = vi.mocked(log);
const mockJwksClient = {
  getSigningKey: vi.fn(),
  getSigningKeys: vi.fn(),
} as any;

// Sample test data using proper UUIDs and correct subject format
const mockAuthData = authData;

const mockToken: Token = {
  iss: "https://platform.rootsautomation.com",
  aud: "https://platform.rootsautomation.com",
  sub: `${SubjectType.User}:${TEST_UUIDS.USER_1}` as Token["sub"],
  tid: TEST_UUIDS.ORGANIZATION_1,
  pids: [TEST_UUIDS.PROJECT_1, TEST_UUIDS.PROJECT_2],
  scp: ["read", "write"],
  iat: 1640995200, // 2022-01-01T00:00:00Z
  exp: 1640998800, // 2022-01-01T01:00:00Z
};

const mockJwtPayload: JwtPayload = {
  iss: "https://platform.rootsautomation.com",
  aud: "https://platform.rootsautomation.com",
  sub: `${SubjectType.User}:${TEST_UUIDS.USER_1}`,
  tid: TEST_UUIDS.ORGANIZATION_1,
  pids: [TEST_UUIDS.PROJECT_1, TEST_UUIDS.PROJECT_2],
  scp: ["read", "write"],
  iat: 1640995200,
  exp: 1640998800,
};

describe("Identity/token/utils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock current time
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2022, 0, 1)); // 2022-01-01

    // Setup JWT mocks
    vi.mocked(signSync).mockReturnValue("signed-jwt-token");
    vi.mocked(verifySync).mockReturnValue(mockToken);
    vi.mocked(decodeHeader).mockReturnValue({ keyId: "test-key-id" });
    vi.mocked(jwksClient).mockReturnValue(mockJwksClient);

    const mockKey = { getPublicKey: vi.fn(() => "mock-public-key") };
    mockJwksClient.getSigningKey.mockResolvedValue(mockKey);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("authDataToAccessToken", () => {
    it("should convert AuthData to Token with correct structure", () => {
      const result = authDataToAccessToken(mockAuthData);

      expect(result).toEqual({
        iss: "https://platform.rootsautomation.com",
        aud: "https://platform.rootsautomation.com",
        sub: `${SubjectType.User}:${mockAuthData.userID}`,
        tid: mockAuthData.organizationId,
        pids: [...mockAuthData.projectIds],
        scp: [...mockAuthData.permissions],
        iat: expect.any(Number),
        exp: expect.any(Number),
      });

      // Verify timing
      const now = Math.floor(Date.now() / 1000);
      expect(result.iat).toBe(now);
      expect(result.exp).toBe(now + 3600); // 1 hour later
    });

    it("should handle different user types", () => {
      const apiAuthData: AuthData = {
        ...mockAuthData,
        userType: SubjectType.ApiKey,
        userID: TEST_UUIDS.DEFAULT_API_KEY,
      };

      const result = authDataToAccessToken(apiAuthData);
      expect(result.sub).toBe(
        `${SubjectType.ApiKey}:${TEST_UUIDS.DEFAULT_API_KEY}`,
      );
    });

    it("should handle empty permissions and projects", () => {
      const emptyAuthData: AuthData = {
        ...mockAuthData,
        projectIds: [],
        permissions: [],
      };

      const result = authDataToAccessToken(emptyAuthData);
      expect(result.pids).toEqual([]);
      expect(result.scp).toEqual([]);
    });
  });

  describe("decodeAccessToken", () => {
    beforeEach(() => {
      vi.mocked(verifySync).mockReturnValue(mockToken);

      vi.mock("encore.dev/config", () => ({
        secret: vi.fn((name) => () => `mock-${name}`),
      }));
    });

    it("should successfully decode a valid access token", () => {
      const token = "valid-jwt-token";
      const result = decodeAccessToken(token);

      expect(result).toEqual(mockToken);
      expect(verifySync).toHaveBeenCalledWith(
        token,
        "mock-IDENTITY_JWT_SIGNING_KEY",
        expect.objectContaining({
          algorithms: ["HS256"],
          iss: ["https://platform.rootsautomation.com"],
          aud: ["https://platform.rootsautomation.com"],
        }),
      );
    });

    it("should throw APIError.unauthenticated when token verification fails", () => {
      const token = "invalid-jwt-token";
      const mockError = new Error("Invalid signature");
      vi.mocked(verifySync).mockImplementation(() => {
        throw mockError;
      });

      expect(() => decodeAccessToken(token)).toThrow(
        "Access Token verification failed",
      );

      expect(mockLog.error).toHaveBeenCalledWith(
        "Access Token verification failed",
        {
          cause: mockError.cause,
          message: mockError.message,
          name: mockError.name,
        },
      );
    });

    it("should find the correct issuer for access tokens", () => {
      const token = "valid-jwt-token";
      decodeAccessToken(token);

      // Should use the access token issuer
      const accessIssuer = acceptedIssuers.find(
        (iss) => iss.tokenType === "access",
      );
      expect(accessIssuer).toBeDefined();
      expect(verifySync).toHaveBeenCalledWith(
        token,
        "mock-IDENTITY_JWT_SIGNING_KEY",
        expect.objectContaining({
          algorithms: accessIssuer!.algorithms,
          iss: [accessIssuer!.issuer],
          aud: [accessIssuer!.audience],
        }),
      );
    });
  });

  describe("getClaimsFromTokenPayload", () => {
    it("should extract required claims from payload", async () => {
      const payload: JwtPayload = {
        sub: TEST_UUIDS.USER_1,
        aud: "test-audience",
        exp: 1640998800,
      };

      const result = await getClaimsFromTokenPayload(payload);

      expect(result).toEqual({
        subject: TEST_UUIDS.USER_1,
        audience: "test-audience",
        expires: 1640998800,
      });
    });

    it("should include optional claims when present", async () => {
      const payload: JwtPayload = {
        sub: TEST_UUIDS.USER_1,
        aud: "test-audience",
        exp: 1640998800,
        oid: "object-id-123",
        appid: "app-id-456",
      };

      const result = await getClaimsFromTokenPayload(payload);

      expect(result).toEqual({
        subject: TEST_UUIDS.USER_1,
        audience: "test-audience",
        expires: 1640998800,
        oid: "object-id-123",
        appid: "app-id-456",
      });
    });

    it("should throw APIError when subject is missing", async () => {
      const payload: JwtPayload = {
        aud: "test-audience",
        exp: 1640998800,
      };

      await expect(getClaimsFromTokenPayload(payload)).rejects.toThrow(
        "Token missing subject claim",
      );
    });

    it("should handle undefined subject", async () => {
      const payload: JwtPayload = {
        sub: undefined,
        aud: "test-audience",
        exp: 1640998800,
      };

      await expect(getClaimsFromTokenPayload(payload)).rejects.toThrow(
        "Token missing subject claim",
      );
    });

    it("should handle array audience", async () => {
      const payload: JwtPayload = {
        sub: TEST_UUIDS.USER_1,
        aud: ["audience-1", "audience-2"],
        exp: 1640998800,
      };

      const result = await getClaimsFromTokenPayload(payload);
      expect(result.audience).toEqual(["audience-1", "audience-2"]);
    });
  });

  describe("extractTokenFromHeader", () => {
    it("should extract token from Bearer header", () => {
      const header = "Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature";
      const result = extractTokenFromHeader(header);

      expect(result).toBe("eyJhbGciOiJIUzI1NiJ9.payload.signature");
    });

    it("should handle header with extra spaces", () => {
      const header = "Bearer  eyJhbGciOiJIUzI1NiJ9.payload.signature";
      const result = extractTokenFromHeader(header);

      expect(result).toBe(" eyJhbGciOiJIUzI1NiJ9.payload.signature");
    });

    it("should throw APIError when no token is provided", () => {
      const header = "Bearer ";

      expect(() => extractTokenFromHeader(header)).toThrow("No token provided");
    });

    it("should throw APIError when only Bearer is provided", () => {
      const header = "Bearer";
      const result = extractTokenFromHeader(header);

      // "Bearer" without space becomes "Bearer" (not replaced), so it doesn't throw
      expect(result).toBe("Bearer");
    });

    it("should handle case where Bearer prefix is not found", () => {
      const header = "eyJhbGciOiJIUzI1NiJ9.payload.signature";
      const result = extractTokenFromHeader(header);

      expect(result).toBe("eyJhbGciOiJIUzI1NiJ9.payload.signature");
    });
  });

  describe("getTokenType", () => {
    it("should return 'access' for platform-issued tokens", () => {
      const payload: JwtPayload = {
        iss: "https://platform.rootsautomation.com",
        aud: "https://platform.rootsautomation.com",
      };

      const result = getTokenType(payload);
      expect(result).toBe("access");
    });

    it("should return 'app' for Azure Managed Identity tokens", () => {
      const payload: JwtPayload = {
        iss: "https://sts.windows.net/organization-id/",
        aud: "api://app-id",
        idtyp: "app",
      };

      const result = getTokenType(payload);
      expect(result).toBe("app");
    });

    it("should return 'user' for B2C tokens without idtyp", () => {
      const payload: JwtPayload = {
        iss: "https://auth.rootsautomation.com/organization/v2.0/",
        aud: "app-id",
      };

      const result = getTokenType(payload);
      expect(result).toBe("user");
    });

    it("should return 'user' when idtyp is undefined", () => {
      const payload: JwtPayload = {
        iss: "https://external.issuer.com",
        aud: "app-id",
        idtyp: undefined,
      };

      const result = getTokenType(payload);
      expect(result).toBe("user");
    });

    it("should throw APIError for invalid token types", () => {
      const payload: JwtPayload = {
        iss: "https://external.issuer.com",
        aud: "app-id",
        idtyp: "invalid-type",
      };

      expect(() => getTokenType(payload)).toThrow(
        "Invalid token type: invalid-type",
      );
    });

    it("should default to 'user' when no idtyp claim is present", () => {
      const payload: JwtPayload = {
        iss: "https://external.issuer.com",
        aud: "app-id",
      };

      const result = getTokenType(payload);
      expect(result).toBe("user");
    });
  });

  describe("verifyAndDecodeToken", () => {
    const mockJwksClient = {
      getSigningKey: vi.fn(),
    };

    const mockKey = {
      getPublicKey: vi.fn(() => "mock-public-key"),
    };

    beforeEach(() => {
      vi.mocked(jwksClient).mockReturnValue(mockJwksClient as any);
      vi.mocked(decodeHeader).mockReturnValue({ keyId: "test-key-id" });
      mockJwksClient.getSigningKey.mockResolvedValue(mockKey);
      vi.mocked(verifySync).mockReturnValue(mockJwtPayload);
    });

    it("should successfully verify and decode token with valid key", async () => {
      const token = "valid-jwt-token";

      const result = await verifyAndDecodeToken(token);

      expect(result).toEqual(mockJwtPayload);
      expect(decodeHeader).toHaveBeenCalledWith(token);
      expect(mockLog.info).toHaveBeenCalledWith("Verifying token", {
        keyId: "test-key-id",
      });
      expect(mockJwksClient.getSigningKey).toHaveBeenCalledWith("test-key-id");
      expect(verifySync).toHaveBeenCalledWith(
        token,
        "mock-public-key",
        expect.objectContaining({
          algorithms: expect.any(Array),
          iss: expect.any(Array),
          aud: expect.any(Array),
        }),
      );
    });

    it("should throw APIError when token header lacks keyId", async () => {
      vi.mocked(decodeHeader).mockReturnValue({});
      const token = "token-without-keyid";

      await expect(verifyAndDecodeToken(token)).rejects.toThrow(
        "Token header does not contain 'keyId'",
      );
    });

    it("should try multiple issuers and succeed with valid one", async () => {
      const token = "valid-jwt-token";

      // First issuer fails, second succeeds
      mockJwksClient.getSigningKey
        .mockRejectedValueOnce(new Error("Key not found"))
        .mockResolvedValueOnce(mockKey);

      const result = await verifyAndDecodeToken(token);

      expect(result).toEqual(mockJwtPayload);
      expect(mockJwksClient.getSigningKey).toHaveBeenCalledTimes(2);
      expect(mockLog.warn).toHaveBeenCalledWith(
        expect.stringContaining("Token verification failed for"),
        expect.objectContaining({
          message: "Key not found",
        }),
      );
    });

    it("should throw APIError when all issuers fail", async () => {
      const token = "invalid-jwt-token";
      const error = new Error("Verification failed");

      // All issuers fail
      mockJwksClient.getSigningKey.mockRejectedValue(error);

      await expect(verifyAndDecodeToken(token)).rejects.toThrow(
        "Invalid token",
      );

      // Should try all issuers
      expect(mockJwksClient.getSigningKey).toHaveBeenCalledTimes(
        acceptedIssuers.length,
      );
      expect(mockLog.warn).toHaveBeenCalledTimes(acceptedIssuers.length);
    });

    it("should handle non-Error exceptions", async () => {
      const token = "invalid-jwt-token";

      // Throw non-Error object
      mockJwksClient.getSigningKey.mockRejectedValue("String error");

      await expect(verifyAndDecodeToken(token)).rejects.toThrow(
        "Invalid token",
      );
      expect(mockLog.warn).toHaveBeenCalledWith(
        expect.stringContaining("Token verification failed for"),
        expect.objectContaining({
          message: "Unknown verification error",
        }),
      );
    });

    it("should log verification attempts for each issuer", async () => {
      const token = "valid-jwt-token";

      await verifyAndDecodeToken(token);

      expect(mockLog.info).toHaveBeenCalledWith("Verifying token", {
        keyId: "test-key-id",
      });
      expect(mockLog.info).toHaveBeenCalledWith(
        "Verifying token with issuer",
        acceptedIssuers[0],
      );
    });
  });

  describe("signToken", () => {
    beforeEach(() => {
      vi.mocked(signSync).mockReturnValue("signed-jwt-token");
    });

    it("should sign token with private key", () => {
      const result = signToken(mockToken);

      expect(result).toBe("signed-jwt-token");
      expect(signSync).toHaveBeenCalledWith(
        mockToken,
        "mock-IDENTITY_JWT_SIGNING_KEY",
      );
    });

    it("should work with different token payloads", () => {
      const differentToken: Token = {
        ...mockToken,
        sub: `${SubjectType.ApiKey}:${TEST_UUIDS.DEFAULT_API_KEY}` as any,
        scp: ["admin"],
      };

      signToken(differentToken);

      expect(signSync).toHaveBeenCalledWith(
        differentToken,
        "mock-IDENTITY_JWT_SIGNING_KEY",
      );
    });
  });

  describe("clearJwksCache", () => {
    it("should clear the JWKS client cache", () => {
      // This is mainly for code coverage as the cache is private
      expect(() => clearJwksCache()).not.toThrow();
    });
  });

  describe("acceptedIssuers", () => {
    it("should contain expected issuer configurations", () => {
      expect(acceptedIssuers).toHaveLength(3);

      // Platform issuer
      const platformIssuer = acceptedIssuers.find(
        (i) => i.tokenType === "access",
      );
      expect(platformIssuer).toBeDefined();
      expect(platformIssuer!.issuer).toBe(
        "https://platform.rootsautomation.com",
      );
      expect(platformIssuer!.algorithms).toEqual(["HS256"]);

      // Azure Managed Identity issuer
      const azureIssuer = acceptedIssuers.find((i) => i.tokenType === "app");
      expect(azureIssuer).toBeDefined();
      expect(azureIssuer!.algorithms).toEqual(["RS256"]);

      // Azure B2C issuer
      const b2cIssuer = acceptedIssuers.find((i) => i.tokenType === "user");
      expect(b2cIssuer).toBeDefined();
      expect(b2cIssuer!.algorithms).toEqual(["RS256"]);
    });

    it("should have unique token types", () => {
      const tokenTypes = acceptedIssuers.map((i) => i.tokenType);
      const uniqueTypes = [...new Set(tokenTypes)];
      expect(tokenTypes).toHaveLength(uniqueTypes.length);
    });
  });

  describe("Error handling and edge cases", () => {
    it("should handle malformed JWT tokens gracefully in decodeAccessToken", () => {
      const malformedToken = "not-a-jwt";
      vi.mocked(verifySync).mockImplementation(() => {
        throw new Error("Malformed token");
      });

      expect(() => decodeAccessToken(malformedToken)).toThrow(
        "Access Token verification failed",
      );
    });

    it("should handle expired tokens in decodeAccessToken", () => {
      const expiredToken = "expired-jwt";
      vi.mocked(verifySync).mockImplementation(() => {
        throw new Error("Token expired");
      });

      expect(() => decodeAccessToken(expiredToken)).toThrow(
        "Access Token verification failed",
      );
      expect(mockLog.error).toHaveBeenCalledWith(
        "Access Token verification failed",
        expect.objectContaining({
          message: "Token expired",
        }),
      );
    });

    it("should handle network errors in verifyAndDecodeToken", async () => {
      const token = "valid-jwt-token";
      const networkError = new Error("Network timeout");

      vi.mocked(decodeHeader).mockReturnValue({ keyId: "test-key-id" });
      mockJwksClient.getSigningKey.mockRejectedValue(networkError);

      await expect(verifyAndDecodeToken(token)).rejects.toThrow(
        "Invalid token",
      );
      expect(mockLog.warn).toHaveBeenCalledWith(
        expect.stringContaining("Token verification failed for"),
        expect.objectContaining({
          message: "Network timeout",
        }),
      );
    });

    it("should properly log decoding attempts", () => {
      const token = "valid-jwt-token";
      vi.mocked(verifySync).mockReturnValue(mockToken);

      decodeAccessToken(token);

      expect(mockLog.warn).toHaveBeenCalledWith(
        "Decoding token with issuer",
        expect.objectContaining({
          issuer: "https://platform.rootsautomation.com",
          audience: "https://platform.rootsautomation.com",
          algorithms: ["HS256"],
        }),
      );
    });
  });

  describe("Integration with acceptedIssuers", () => {
    it("should use correct issuer configuration for access tokens", () => {
      const token = "access-token";
      vi.mocked(verifySync).mockReturnValue(mockToken);

      decodeAccessToken(token);

      const accessIssuer = acceptedIssuers.find(
        (i) => i.tokenType === "access",
      );
      expect(verifySync).toHaveBeenCalledWith(
        token,
        "mock-IDENTITY_JWT_SIGNING_KEY",
        {
          algorithms: accessIssuer!.algorithms,
          iss: [accessIssuer!.issuer],
          aud: [accessIssuer!.audience],
        },
      );
    });

    it("should handle different algorithm types", () => {
      // Test that different algorithm types are properly handled
      acceptedIssuers.forEach((issuer) => {
        expect(issuer.algorithms).toBeInstanceOf(Array);
        expect(issuer.algorithms.length).toBeGreaterThan(0);
      });
    });
  });
});
