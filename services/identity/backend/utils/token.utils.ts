import {
  Algorithm,
  decodeHeader,
  signSync,
  verifySync,
} from "@node-rs/jsonwebtoken";
import jwksClient from "jwks-rsa";
import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { secret } from "encore.dev/config";
import type { AuthData } from "@roots-ai/platform-types/auth";
import type { Token } from "@roots-ai/platform-types/token";
import {
  JwtPayload,
  TokenType,
  TokenClaims,
  AcceptedIssuer,
} from "@/identity/backend/types/token.interfaces";

// Cache for JWKS clients to avoid recreation
const jwksClients = new Map<AcceptedIssuer, jwksClient.JwksClient>();

const issuer = "https://platform.rootsautomation.com";
const audience = "https://platform.rootsautomation.com";
const expiresIn = 3600; // 1 hour
const jwksCacheMaxAge = 600000; // 10 minutes
const privateKey = secret("IDENTITY_JWT_SIGNING_KEY");

export const acceptedIssuers: AcceptedIssuer[] = [
  {
    issuer: issuer,
    algorithms: ["HS256" as Algorithm.HS256],
    audience: audience,
    jwksUri: "", // HS256 does not use JWKS
    tokenType: "access",
  },

  // Azure Managed Identity
  {
    issuer: "https://sts.windows.net/0e39e77c-3baf-4f4d-a6c5-312fcc53d5bd/",
    algorithms: ["RS256" as Algorithm.RS256],
    audience: "",
    jwksUri:
      "https://sts.windows.net/0e39e77c-3baf-4f4d-a6c5-312fcc53d5bd/discovery/v2.0/keys",
    tokenType: "app",
  },

  // Prod Azure AD B2C
  {
    issuer:
      "https://auth.rootsautomation.com/8b11f80d-85a3-4aeb-8d86-3867b4a28838/v2.0/",
    algorithms: ["RS256" as Algorithm.RS256],
    audience: "24f16aa1-be37-469e-9f76-5561037db990",
    jwksUri:
      "https://auth.rootsautomation.com/8b11f80d-85a3-4aeb-8d86-3867b4a28838/b2c_1_susi/discovery/v2.0/keys",
    tokenType: "user",
  },
];

export function authDataToAccessToken(authData: AuthData): Token {
  const now = Math.floor(Date.now() / 1000);

  return {
    iss: issuer,
    aud: audience,
    sub: `${authData.userType}:${authData.userID}`,
    tid: authData.tenantId,
    pids: authData.projectIds,
    scp: authData.permissions,
    iat: now,
    exp: now + expiresIn,
  };
}

/**
 * Decode and verify bearer access token issued by our own platform, shortcutting around `verifyAndDecodeToken()`
 */
export function decodeAccessToken(token: string): Token {
  const issuer = acceptedIssuers.find((iss) => iss.tokenType === "access")!;

  try {
    return decodeToken(token, privateKey(), issuer) as Token;
  } catch (error) {
    const e = error as Error;
    log.error("Access Token verification failed", {
      cause: e.cause,
      message: e.message,
      name: e.name,
    });
    throw APIError.unauthenticated("Access Token verification failed");
  }
}

export async function getClaimsFromTokenPayload(
  payload: JwtPayload,
): Promise<TokenClaims> {
  const subject = payload.sub;
  if (!subject) {
    throw APIError.unauthenticated("Token missing subject claim");
  }

  const claims: TokenClaims = {
    audience: payload.aud,
    expires: payload.exp,
    subject,
  };

  // Add optional claims if present
  if (payload.oid) {
    claims.oid = payload.oid;
  }

  if (payload.appid) {
    claims.appid = payload.appid;
  }

  return claims;
}

/**
 * Extract bearer token from Authorization header
 */
export function extractTokenFromHeader(header: string): string {
  const token = header.replace(/^Bearer\s/, "");

  if (!token) {
    throw APIError.unauthenticated("No token provided");
  }
  return token;
}

/**
 * Determine token type based on claims
 * - Tokens issued by the Platform are access tokens
 * - Azure Managed Identity includes 'idtyp' claim to indicate token type, we support only 'app'
 * - Azure B2C user tokens typically do not include 'idtyp', so we default to 'user'
 */
export function getTokenType(payload: JwtPayload): TokenType {
  if (payload.iss === issuer && payload.aud === audience) {
    return "access";
  }

  const type = payload.idtyp;
  if (type && type !== "app") {
    throw APIError.unauthenticated(`Invalid token type: ${type}`);
  }

  // Default to user
  return type || "user";
}

/**
 * Verify token signature and decode payload when we don't know the issuer in advance
 */
export async function verifyAndDecodeToken(token: string): Promise<JwtPayload> {
  // Decode header to get key ID for JWKS lookup
  const header = decodeHeader(token);
  const keyId = header.keyId;

  log.info("Verifying token", header);

  if (!keyId) {
    throw APIError.unauthenticated("Token header does not contain 'keyId'");
  }

  // Try verification with each accepted issuer until one succeeds
  let lastError: Error | null = null;

  for (const issuer of acceptedIssuers) {
    log.info("Verifying token with issuer", issuer);

    try {
      const client = getJwksClient(issuer);
      const key = await client.getSigningKey(keyId);
      const signingKey = key.getPublicKey();

      return decodeToken(token, signingKey, issuer);
    } catch (error) {
      lastError =
        error instanceof Error
          ? error
          : new Error("Unknown verification error");
      log.warn(`Token verification failed for ${issuer.issuer}`, {
        cause: lastError.cause,
        message: lastError.message,
        name: lastError.name,
      });
      // Continue to next issuer
      continue;
    }
  }

  throw APIError.unauthenticated("Invalid token");
}

function decodeToken(
  token: string,
  signingKey: string,
  issuer: AcceptedIssuer,
): JwtPayload {
  log.warn("Decoding token with issuer", {
    issuer: issuer.issuer,
    audience: issuer.audience,
    algorithms: issuer.algorithms,
  });

  return verifySync(token, signingKey, {
    algorithms: issuer.algorithms,
    iss: [issuer.issuer],
    aud: [issuer.audience],
  }) satisfies JwtPayload;
}

export function signToken(payload: Token) {
  return signSync(payload, privateKey());
}

/**
 * Get JWKS client for a given issuer
 */
function getJwksClient(issuer: AcceptedIssuer): jwksClient.JwksClient {
  if (!jwksClients.has(issuer)) {
    const client = jwksClient({
      jwksUri: issuer.jwksUri,
      cache: true,
      cacheMaxAge: jwksCacheMaxAge,
      rateLimit: true,
      jwksRequestsPerMinute: 5,
      timeout: 30000,
    });

    jwksClients.set(issuer, client);
  }

  return jwksClients.get(issuer)!;
}

/**
 * Clear JWKS client cache (useful for testing or when rotating keys)
 */
export function clearJwksCache(): void {
  jwksClients.clear();
}
