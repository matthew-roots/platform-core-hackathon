import { Algorithm } from "@node-rs/jsonwebtoken";

export interface AcceptedIssuer {
  issuer: string;
  algorithms: Algorithm[];
  audience: string;
  jwksUri: string;
  tokenType: TokenType;
}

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

export type TokenType = "access" | "user" | "app";

// Interface for verified token data
export interface TokenClaims {
  subject: string;
  audience: string | string[] | undefined;
  expires: number | undefined;
  oid?: string;
  appid?: string;
}
