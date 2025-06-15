// standard claims https://datatracker.ietf.org/doc/html/rfc7519#section-4.1
export interface JwtPayload {
  [key: string]: any;
  iss?: string | undefined;
  sub?: string | undefined;
  aud?: string | string[] | undefined;
  exp?: number | undefined;
  nbf?: number | undefined;
  iat?: number | undefined;
  jti?: string | undefined;
}

export type TokenType = "user" | "app";

// Interface for verified token data
export interface TokenClaims {
  tokenType: TokenType;
  subject: string;
  audience: string | string[] | undefined;
  expires: number | undefined;
  oid?: string;
  appid?: string;
}

// Configuration for token verification
export interface TokenVerificationConfig {
  acceptedIssuers: Record<string, string>;
  expectedAudience: string;
  jwksCacheMaxAge?: number;
}
