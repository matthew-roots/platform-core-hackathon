import {
  Algorithm,
  decodeHeader,
  signSync,
  verifySync,
} from "@node-rs/jsonwebtoken";
import jwksClient from "jwks-rsa";
import { APIError } from "encore.dev/api";
import { secret } from "encore.dev/config";
import {
  JwtPayload,
  TokenVerificationConfig,
  TokenType,
  TokenClaims,
} from "@/Auth/token/interfaces";
import log from "encore.dev/log";
import { AuthData, Token } from "../models";

// Cache for JWKS clients to avoid recreation
const jwksClients = new Map<string, jwksClient.JwksClient>();

const issuer = "https://platform.rootsautomation.com";
const audience = "https://platform.rootsautomation.com";
const expiresIn = 3600; // 1 hour

const privateKey = secret("JWT_PRIVATE_KEY");
const publicKey = secret("JWT_PUBLIC_KEY");

export const tokenVerificationConfig: TokenVerificationConfig = {
  acceptedIssuers: {
    // Azure Managed Identity
    "https://sts.windows.net/0e39e77c-3baf-4f4d-a6c5-312fcc53d5bd/":
      "https://sts.windows.net/0e39e77c-3baf-4f4d-a6c5-312fcc53d5bd/discovery/v2.0/keys",

    // Prod Azure AD B2C
    "https://auth.rootsautomation.com/8b11f80d-85a3-4aeb-8d86-3867b4a28838/v2.0/":
      "https://auth.rootsautomation.com/8b11f80d-85a3-4aeb-8d86-3867b4a28838/b2c_1_susi/discovery/v2.0/keys",
  },

  // Prod Platform in Azure B2C
  expectedAudience: "24f16aa1-be37-469e-9f76-5561037db990",
};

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

export function generateToken(payload: Token) {
  return signSync(payload, privateKey());
}

export function decodeAuthToken(token: string): Token {
  return decodeToken(token, publicKey(), issuer, audience) as Token;
}

/**
 * Verify and decode bearer access token from Azure B2C or Azure Managed Identity
 */
export async function getClaimsFromIdentityToken(
  token: string,
  config: TokenVerificationConfig,
): Promise<TokenClaims> {
  const payload = await verifyAndDecodeToken(token, config);

  const subject = getTokenSubject(payload);
  const tokenType = getTokenType(payload);

  const claims: TokenClaims = {
    audience: payload.aud,
    expires: payload.exp,
    tokenType,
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
 * Get and validate token subject
 */
function getTokenSubject(payload: JwtPayload): string {
  // Validate subject exists
  const subject = payload.sub;
  if (!subject) {
    throw APIError.unauthenticated("Token missing subject claim");
  }

  return subject;
}

/**
 * Azure Managed Identity includes 'idtyp' claim to indicate token type
 * Azure B2C user tokens typically do not include 'idtyp', so we default to 'user'
 */
function getTokenType(payload: JwtPayload): TokenType {
  const type = payload.idtyp;
  if (type && type !== "app") {
    throw APIError.unauthenticated(`Invalid token type: ${type}`);
  }

  // Default to user
  return type || "user";
}

/**
 * Verify token signature and decode payload
 */
async function verifyAndDecodeToken(
  token: string,
  config: TokenVerificationConfig = tokenVerificationConfig,
): Promise<JwtPayload> {
  // Decode header to get key ID for JWKS lookup
  const header = decodeHeader(token);
  const keyId = header.keyId;

  log.info("Verifying token", header);

  if (!keyId) {
    throw APIError.unauthenticated("Token header does not contain 'keyId'");
  }

  // Try verification with each accepted issuer until one succeeds
  let lastError: Error | null = null;

  for (const issuer in config.acceptedIssuers) {
    log.info("Verifying token with issuer", { issuer });

    try {
      const client = getJwksClient(issuer, config);
      const key = await client.getSigningKey(keyId);
      const signingKey = key.getPublicKey();

      return decodeToken(token, signingKey, issuer, config.expectedAudience);
    } catch (error) {
      lastError =
        error instanceof Error
          ? error
          : new Error("Unknown verification error");
      log.warn(`Token verification failed for ${issuer}`, {
        cause: lastError.cause,
        message: lastError.message,
        name: lastError.name,
      });
      // Continue to next issuer
      continue;
    }
  }

  throw APIError.unauthenticated(lastError?.message || "Unknown error");
}

export function decodeToken(
  token: string,
  signingKey: string,
  issuer: string,
  audience: string,
): JwtPayload {
  return verifySync(token, signingKey, {
    algorithms: ["RS256" as Algorithm.RS256],
    iss: [issuer], // Only check against this specific issuer
    aud: [audience],
  }) satisfies JwtPayload;
}

/**
 * Get JWKS client for a given issuer
 */
function getJwksClient(
  issuer: string,
  config: TokenVerificationConfig,
): jwksClient.JwksClient {
  if (!jwksClients.has(issuer)) {
    // Determine JWKS URI based on issuer
    const jwksUri = config.acceptedIssuers[issuer];

    const client = jwksClient({
      jwksUri,
      cache: true,
      cacheMaxAge: config.jwksCacheMaxAge ?? 600000, // 10 minutes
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
